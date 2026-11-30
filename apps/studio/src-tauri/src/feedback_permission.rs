//! The Screen Recording explainer (HAL-18817, sketch on HAL-18562 §4).
//! macOS asks the person before an app may read the screen, in words Studio
//! can't change. So a press without that permission asks nothing: it opens
//! Studio's own small window, `feedback-permission`, which says why and
//! what to do. Only its Continue button may bring up the system's prompt
//! (`permission_request`), and only while that window has focus, so no key
//! press and no other window can. Its other button opens Privacy & Security
//! → Screen & System Audio Recording (`permission_settings`).
//!
//! macOS can't tell "denied" from "never asked", so `permission_request`
//! saves `feedback.screenCaptureAsked`, and the page shows "Open System
//! Settings" instead of Continue once it is set. It is a hint for the page
//! only: a press always reads the permission itself, because the person may
//! have turned it on in System Settings without ever choosing Continue.

use halonic_screen_still::Access;
use serde_json::{Value, json};
use tauri::webview::{WebviewWindow, WebviewWindowBuilder};
use tauri::{AppHandle, LogicalSize, Manager, Runtime};

use super::log;
use super::shortcut::SHORTCUT_SETTING;

/// The label of the explainer's window.
pub const PERMISSION_WINDOW: &str = "feedback-permission";

/// The host setting saved once Continue asked macOS for the permission.
pub const ASKED_SETTING: &str = "feedback.screenCaptureAsked";

/// Privacy & Security → Screen & System Audio Recording in System Settings.
#[cfg(target_os = "macos")]
const SCREEN_RECORDING_SETTINGS: &str =
    "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture";

/// The script that hands the explainer's page what it shows before its own
/// scripts run: whether Continue was used once, and the saved shortcut, or
/// `null` for the default. The window gets no host settings command, so this
/// is the only way it learns them.
pub fn page_state(asked: bool, shortcut: Option<&str>) -> String {
    let state = json!({ "asked": asked, "shortcut": shortcut });
    format!("window.__HALONIC_FEEDBACK_PERMISSION__ = {state};")
}

/// The answer to `permission_request`. `granted` means the app may read the
/// screen now, not that the person said yes: macOS usually applies a new
/// permission only after the app restarts.
pub fn access_answer(access: Access) -> &'static str {
    match access {
        Access::Granted => "granted",
        Access::NotGranted => "not_granted",
    }
}

/// Opens the explainer, or brings it forward when it is already open.
pub fn show_permission<R: Runtime>(app: &AppHandle<R>) {
    let shown = match app.get_webview_window(PERMISSION_WINDOW) {
        Some(window) => window.set_focus(),
        None => permission_window(app).and_then(|window| {
            window.set_size(LogicalSize::new(600.0, 380.0))?;
            window.center()?;
            window.show()?;
            window.set_focus()
        }),
    };
    if let Err(error) = shown {
        log(format!("the Screen Recording window didn't show: {error}"));
    }
}

/// The explainer's window: hidden, borderless and always on top, on the
/// app's own page, like the not-available window.
fn permission_window<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<WebviewWindow<R>> {
    let asked = saved(app, ASKED_SETTING) == Some(Value::Bool(true));
    let shortcut = saved(app, SHORTCUT_SETTING);
    let state = page_state(asked, shortcut.as_ref().and_then(Value::as_str));
    let mut config = crate::window::app_window_config(app);
    config.label = PERMISSION_WINDOW.to_owned();
    config.visible = false;
    config.decorations = false;
    config.always_on_top = true;
    config.skip_taskbar = true;
    config.resizable = false;
    WebviewWindowBuilder::from_config(app, &config)?
        .initialization_script(&state)
        .build()
}

/// One saved host setting; one that can't be read is logged and counts as
/// not saved.
fn saved<R: Runtime>(app: &AppHandle<R>, key: &str) -> Option<Value> {
    crate::host_settings::saved_value(app, key).unwrap_or_else(|refusal| {
        log(format!("{key} wasn't read: {refusal:?}"));
        None
    })
}

/// Refuses every window but the explainer, whatever its capability says.
fn explainer_only<R: Runtime>(window: &WebviewWindow<R>) -> Result<(), &'static str> {
    if window.label() == PERMISSION_WINDOW {
        Ok(())
    } else {
        Err("not_the_permission_window")
    }
}

/// The explainer's Continue: saves `feedback.screenCaptureAsked` and asks
/// macOS for Screen Recording, which shows the system's prompt the first
/// time. Refused as `not_focused` unless the explainer has focus, so a
/// script can't ask from behind another app. Elsewhere it answers `granted`.
#[tauri::command]
pub async fn permission_request<R: Runtime>(
    window: WebviewWindow<R>,
) -> Result<&'static str, &'static str> {
    explainer_only(&window)?;
    if !window.is_focused().unwrap_or(false) {
        return Err("not_focused");
    }
    let app = window.app_handle().clone();
    let access = tauri::async_runtime::spawn_blocking(move || {
        let asked = Value::Bool(true);
        if let Err(refusal) = crate::host_settings::save(&app, ASKED_SETTING, Some(&asked)) {
            log(format!("{ASKED_SETTING} isn't saved: {refusal:?}"));
        }
        halonic_screen_still::request_access()
    })
    .await
    .map_err(|_| "failed")?;
    Ok(access_answer(access))
}

/// The explainer's "Open System Settings": opens Privacy & Security →
/// Screen & System Audio Recording. Elsewhere it does nothing.
#[tauri::command]
pub fn permission_settings<R: Runtime>(window: WebviewWindow<R>) -> Result<(), &'static str> {
    explainer_only(&window)?;
    open_screen_settings(window.app_handle())
}

#[cfg(target_os = "macos")]
fn open_screen_settings<R: Runtime>(app: &AppHandle<R>) -> Result<(), &'static str> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_url(SCREEN_RECORDING_SETTINGS, None::<&str>)
        .map_err(|error| {
            log(format!("System Settings didn't open: {error}"));
            "failed"
        })
}

#[cfg(not(target_os = "macos"))]
fn open_screen_settings<R: Runtime>(_app: &AppHandle<R>) -> Result<(), &'static str> {
    Ok(())
}
