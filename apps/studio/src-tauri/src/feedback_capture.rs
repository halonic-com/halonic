//! The feedback capture's native side (HAL-18778, sketch on HAL-18562).
//! The shortcut is heard only by the focused one of Studio's own windows, never
//! system-wide: the focused window's page asks `plugin:feedback|start`, which takes one
//! still of that window's own area, in memory, never in a file, and only
//! while that window is focused, visible and not minimised, so a page script in a window behind
//! another app can't capture what covers it. The page
//! then draws its see-through selection overlay over the live app, showing
//! the still (`plugin:feedback|still`) inside the box being drawn, and
//! hands the box to `plugin:feedback|select`; the Send feedback dialog,
//! in that same window, gets only that crop (`plugin:feedback|crop`). No
//! window opens for it (HAL-19528). Where no still can be
//! taken, such as Linux on Wayland or macOS before 14, `start` opens a small
//! window that says so; on macOS without Screen Recording it opens Studio's
//! explainer instead (`feedback_permission.rs`).

use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Instant;

use halonic_screen_still::{ScreenArea, StillError};
use serde::Serialize;
use tauri::async_runtime::Mutex as AsyncMutex;
use tauri::ipc::Response;
use tauri::plugin::TauriPlugin;
use tauri::webview::{WebviewWindow, WebviewWindowBuilder};
use tauri::{AppHandle, LogicalSize, Manager, Runtime, Webview};

#[path = "feedback_held.rs"]
mod held;
#[path = "feedback_permission.rs"]
mod permission;
#[path = "feedback_shortcut.rs"]
mod shortcut;
#[path = "feedback_without_screenshot.rs"]
mod without_screenshot;
use held::{
    CallerState, Capturing, Held, Press, STILL_LIFETIME, SelectedBox, UNAVAILABLE_WINDOW,
    still_bytes,
};

/// Whether `label` is one of Studio's own windows (Studio, Halonic Inbox,
/// Halonic Messenger and each rail entry's own window), the only windows that
/// may start a capture of their own area and select from it.
fn studio_window(label: &str) -> bool {
    crate::focused_apps::window_labels().contains(&label)
}

/// What is held between the press and the send.
#[derive(Default)]
pub struct FeedbackCapture {
    held: Mutex<Held>,
    /// Held by a shortcut change until it is saved.
    changing: AsyncMutex<()>,
}

/// The `feedback` plugin, whose commands build.rs names, so each needs its
/// capability.
pub fn commands<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("feedback")
        .invoke_handler(tauri::generate_handler![
            start,
            still,
            select,
            crop,
            end,
            shortcut::shortcut_set,
            permission::permission_request,
            permission::permission_settings,
            without_screenshot::without_screenshot
        ])
        .setup(|app, _api| {
            app.manage(FeedbackCapture::default());
            Ok(())
        })
        .build()
}

fn held<R: Runtime>(app: &AppHandle<R>) -> MutexGuard<'_, Held> {
    let state = app.state::<FeedbackCapture>().inner();
    state.held.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The size of the still `start` took, in device pixels, so the page can
/// turn its CSS pixels into the still's.
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct Started {
    pub width: u32,
    pub height: u32,
}

/// A press of the feedback shortcut in one of Studio's own windows. Takes
/// one still of that window's own area and holds it. Refused as
/// `not_focused` unless the calling window is focused, visible and not
/// minimised: the still is the screen under the window, so a window behind
/// another app would capture that app. Refused as `busy` while a still is being taken, as
/// `unavailable` (after opening the window that says so) where no still
/// can be taken, and as `no_permission` (after opening the explainer) on
/// macOS without Screen Recording; it never asks for it. Async, because Windows can't open a window from a command
/// on the main thread.
#[tauri::command]
pub async fn start<R: Runtime>(window: WebviewWindow<R>) -> Result<Started, &'static str> {
    if !studio_window(window.label()) {
        return Err("not_a_studio_window");
    }
    if !caller_state(&window).may_capture() {
        return Err("not_focused");
    }
    let app = window.app_handle().clone();
    let pressed = window.label().to_owned();
    let press = held(&app).on_press();
    match press {
        Press::Ignore => Err("busy"),
        Press::Capture => {
            let taking = app.clone();
            let taken = tauri::async_runtime::spawn_blocking(move || {
                let state = taking.state::<FeedbackCapture>();
                let _capturing = Capturing(&state.held);
                take_window_still(&taking, &window)
            })
            .await
            .map_err(|_| "failed")?;
            match taken {
                Ok(started) => Ok(started),
                Err(error) => {
                    let shown = shown_for(error.downcast_ref::<StillError>());
                    if shown != Shown::Nothing {
                        held(&app).refuse(&pressed);
                    }
                    match shown {
                        Shown::Explainer => permission::show_permission(&app),
                        Shown::Unavailable => show_unavailable(&app),
                        Shown::Nothing => {
                            finish(&app);
                            log(format!("no screenshot was taken: {error}"));
                        }
                    }
                    Err(shown.refusal())
                }
            }
        }
    }
}

/// What a press shows when no still was taken.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Shown {
    /// macOS without Screen Recording: Studio's explainer, never the
    /// system's prompt.
    Explainer,
    /// No way to take a still here: the window that says so.
    Unavailable,
    /// Taking it failed: nothing, and the feedback ends.
    Nothing,
}

impl Shown {
    /// The refusal `start` answers with.
    fn refusal(self) -> &'static str {
        match self {
            Self::Explainer => "no_permission",
            Self::Unavailable => "unavailable",
            Self::Nothing => "failed",
        }
    }
}

/// What a press shows for the error that stopped its still.
fn shown_for(error: Option<&StillError>) -> Shown {
    match error {
        Some(StillError::NoPermission) => Shown::Explainer,
        Some(StillError::Unavailable) => Shown::Unavailable,
        _ => Shown::Nothing,
    }
}

/// The calling window's state; one the system can't tell counts against
/// capturing.
fn caller_state<R: Runtime>(window: &WebviewWindow<R>) -> CallerState {
    CallerState {
        focused: window.is_focused().unwrap_or(false),
        visible: window.is_visible().unwrap_or(false),
        minimized: window.is_minimized().unwrap_or(true),
    }
}

/// Takes the still of `window`'s own area, inside its frame, and holds it,
/// for that window only, for STILL_LIFETIME. The error is `Send` because
/// it comes back from the blocking task `start` runs this on.
fn take_window_still<R: Runtime>(
    app: &AppHandle<R>,
    window: &WebviewWindow<R>,
) -> Result<Started, Box<dyn std::error::Error + Send + Sync>> {
    let position = window.inner_position()?;
    let size = window.inner_size()?;
    let area = ScreenArea {
        left: position.x,
        top: position.y,
        width: size.width,
        height: size.height,
        scale_factor: window.scale_factor()?,
    };
    let still = halonic_screen_still::take(&area)?;
    let started = Started {
        width: still.width,
        height: still.height,
    };
    let press = held(app).hold(still, window.label(), Instant::now());
    let timer = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(STILL_LIFETIME).await;
        held(&timer).expire(press);
    });
    Ok(started)
}

/// The small window that says screen capture isn't available on this
/// system yet, brought forward when it is already open.
fn show_unavailable<R: Runtime>(app: &AppHandle<R>) {
    let shown = match app.get_webview_window(UNAVAILABLE_WINDOW) {
        Some(window) => window.set_focus(),
        None => unavailable_window(app).and_then(|window| {
            window.set_size(LogicalSize::new(440.0, 220.0))?;
            window.center()?;
            window.show()?;
            window.set_focus()
        }),
    };
    if let Err(error) = shown {
        log(format!("the not-available window didn't show: {error}"));
    }
}

/// The not-available window: hidden, borderless and always on top, on the
/// app's own page.
fn unavailable_window<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<WebviewWindow<R>> {
    let mut config = crate::window::app_window_config(app);
    config.label = UNAVAILABLE_WINDOW.to_owned();
    config.visible = false;
    config.decorations = false;
    config.always_on_top = true;
    config.skip_taskbar = true;
    config.resizable = false;
    WebviewWindowBuilder::from_config(app, &config)?.build()
}

/// Drops the still and the crop, and closes the not-available window and
/// the Screen Recording explainer.
fn finish<R: Runtime>(app: &AppHandle<R>) {
    held(app).clear();
    for label in [UNAVAILABLE_WINDOW, permission::PERMISSION_WINDOW] {
        if let Some(window) = app.get_webview_window(label)
            && let Err(error) = window.close()
        {
            log(format!("{label} didn't close: {error}"));
        }
    }
}

fn log(message: String) {
    halonic_shell_log::record("feedback", message);
}

/// Keeps the crop of `area` of the still the calling window's press took
/// and drops the still; that window's page then shows the Send feedback
/// dialog. Refused as `other_window`, leaving what is held alone, when
/// another window's press took it, and as `gone`, ending the feedback, when
/// there is no still.
#[tauri::command]
pub fn select<R: Runtime>(webview: Webview<R>, area: SelectedBox) -> Result<(), &'static str> {
    if !studio_window(webview.label()) {
        return Err("not_a_studio_window");
    }
    let app = webview.app_handle().clone();
    let selected = held(&app).select(webview.label(), area.into(), Instant::now());
    if selected == Err("gone") {
        finish(&app);
    }
    selected
}

/// The whole still, for the overlay of the window whose press took it, so
/// the box it draws shows what the crop will hold; `other_window` for any
/// other window, or `gone`.
#[tauri::command]
pub fn still<R: Runtime>(webview: Webview<R>) -> Result<Response, &'static str> {
    if !studio_window(webview.label()) {
        return Err("not_a_studio_window");
    }
    let app = webview.app_handle().clone();
    let mut held = held(&app);
    held.whole_still(webview.label(), Instant::now())
        .map(|still| Response::new(still_bytes(still)))
}

/// The crop, for the Send feedback dialog in the window whose press took
/// it; `other_window` for any other window, or `gone`.
#[tauri::command]
pub fn crop<R: Runtime>(webview: Webview<R>) -> Result<Response, &'static str> {
    let app = webview.app_handle().clone();
    let held = held(&app);
    held.crop(webview.label())
        .map(|crop| Response::new(still_bytes(crop)))
}

/// Ends the feedback: Esc, Cancel, a sent feedback, or "Not now" where
/// capture isn't available or isn't allowed. Keeps nothing.
#[tauri::command]
pub fn end<R: Runtime>(app: AppHandle<R>) {
    finish(&app);
}

#[cfg(test)]
#[path = "feedback_permission_tests.rs"]
mod permission_tests;
#[cfg(test)]
#[path = "feedback_press_tests.rs"]
mod press_tests;
#[cfg(test)]
#[path = "feedback_capture_tests.rs"]
mod tests;
#[cfg(test)]
#[path = "feedback_without_screenshot_tests.rs"]
mod without_screenshot_tests;
