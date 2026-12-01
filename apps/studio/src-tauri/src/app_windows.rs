//! A rail entry's own window (HAL-22569, plan approved on HAL-22566):
//! Studio's window opens a sub-app, such as Runs, in a window of its own
//! through `open_app_window`, on the workspace it has open. There is one
//! window per app, labelled with its name (`focused_apps`): asking again
//! brings it forward, and loads it again on the workspace asked for when it
//! was asked for another. An item of another sub-app goes back to Studio's
//! window through `open_in_main_window`, which brings that window forward,
//! or opens it when it was closed.
//!
//! A window that has to open, or to load again, isn't listening yet, so the
//! shell keeps what it is asked to show, and the page takes it once on
//! start through `take_window_request`, as Studio's window takes a run
//! notification's click (`pending_click.rs`). Taking it clears it, so a
//! reload never opens it twice. The shell only checks the strings' length:
//! the page checks the workspace and the item again.

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime, WebviewWindow};

use super::{FocusedApp, STUDIO_WINDOW};

/// The event Studio's window hears when an app window sends it an item.
pub const OPEN_IN_MAIN_WINDOW_EVENT: &str = "open-in-main-window";

/// The longest workspace location or item the shell keeps, in bytes.
const LONGEST: usize = 2048;

/// What the shell keeps for a window's page to take on start.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum WindowRequest {
    /// For an app window: the workspace to open.
    Workspace(String),
    /// For Studio's window: the item an app window sent it.
    Item(String),
}

/// The item Studio's window hears about, as `OPEN_IN_MAIN_WINDOW_EVENT`.
#[derive(Clone, Debug, Serialize)]
struct SentItem {
    item: String,
}

#[derive(Default)]
struct Requests {
    /// What each window's page hasn't taken yet, by label.
    waiting: HashMap<String, WindowRequest>,
    /// The workspace each open app window was last asked for, by label.
    asked: HashMap<String, String>,
}

/// The requests the shell keeps, managed on the first one.
#[derive(Default)]
struct AppWindowsState(Mutex<Requests>);

/// The `open_app_window` command: opens `app`'s own window on `workspace`,
/// the location Studio's window has open, or brings it forward when it is
/// open; one asked for another workspace loads again on this one. Only
/// Studio's window is granted it (capabilities/desktop-open-app-window.json).
/// Refused as `unknown_app` for a name no app window has (quick ask's box
/// included), `bad_workspace` for an empty or too long location, and
/// `failed` when the window can't open, with the reason in the shell's log.
#[tauri::command]
pub async fn open_app_window<R: Runtime>(
    handle: AppHandle<R>,
    app: String,
    workspace: String,
) -> Result<(), &'static str> {
    let Some(app) = FocusedApp::window_named(&app) else {
        return Err("unknown_app");
    };
    if !fits(&workspace) {
        return Err("bad_workspace");
    }
    show_on(&handle, app, workspace).map_err(|error| {
        halonic_shell_log::record("window", format!("{} didn't open: {error}", app.title()));
        "failed"
    })
}

/// The `open_in_main_window` command: sends `item`, the page's name for an
/// item of another sub-app, to Studio's window, which opens it in its
/// active tab, and brings that window forward, or opens it when it was
/// closed. Only the app windows are granted it
/// (capabilities/desktop-open-in-main-window.json). Refused as `bad_item`
/// for an empty or too long item, and `failed` when Studio's window can't
/// show, with the reason in the shell's log.
#[tauri::command]
pub async fn open_in_main_window<R: Runtime>(
    handle: AppHandle<R>,
    item: String,
) -> Result<(), &'static str> {
    if !fits(&item) {
        return Err("bad_item");
    }
    send_to_studio(&handle, item).map_err(|error| {
        halonic_shell_log::record("window", format!("Studio's window didn't show: {error}"));
        "failed"
    })
}

/// The `take_window_request` command: what the shell kept for the calling
/// window, once, then `None`. It takes the window from the call, never from
/// an argument. Studio's and the app windows are granted it
/// (capabilities/desktop-window-request.json).
#[tauri::command]
pub fn take_window_request<R: Runtime>(window: WebviewWindow<R>) -> Option<WindowRequest> {
    lock(window.app_handle()).waiting.remove(window.label())
}

/// Forgets what the shell kept for the window labelled `label`, once it is
/// gone: a window opened again later shows what it is asked for then.
pub fn closed<R: Runtime>(handle: &AppHandle<R>, label: &str) {
    if handle.try_state::<AppWindowsState>().is_none() {
        return;
    }
    let mut requests = lock(handle);
    requests.waiting.remove(label);
    requests.asked.remove(label);
}

/// Shows `app`'s window on `workspace`, loading it again when it was open
/// on another, and brings it forward.
fn show_on<R: Runtime>(
    handle: &AppHandle<R>,
    app: FocusedApp,
    workspace: String,
) -> tauri::Result<()> {
    let label = app.name();
    let open = handle.get_webview_window(label);
    {
        let mut requests = lock(handle);
        let same = requests.asked.get(label) == Some(&workspace);
        if open.is_some() && same {
            drop(requests);
            return super::show(handle, Some(app));
        }
        // Kept before the window opens or loads, so its page can't start before it.
        let request = WindowRequest::Workspace(workspace.clone());
        requests.waiting.insert(label.to_owned(), request);
        requests.asked.insert(label.to_owned(), workspace);
    }
    let shown = match open {
        Some(window) => window
            .reload()
            .and_then(|()| super::show(handle, Some(app))),
        None => super::show(handle, Some(app)),
    };
    // A window that didn't open or load drops it, so a later start can't open it.
    shown.inspect_err(|_| closed(handle, label))
}

/// Brings Studio's window forward and tells it about `item`. When the
/// window was closed its page isn't listening yet, so the item waits for
/// the page to take it instead.
fn send_to_studio<R: Runtime>(handle: &AppHandle<R>, item: String) -> tauri::Result<()> {
    if handle.get_webview_window(STUDIO_WINDOW).is_none() {
        let request = WindowRequest::Item(item);
        lock(handle)
            .waiting
            .insert(STUDIO_WINDOW.to_owned(), request);
        return crate::open_windows_track::open_studio(handle)
            .inspect_err(|_| closed(handle, STUDIO_WINDOW));
    }
    crate::open_windows_track::open_studio(handle)?;
    handle.emit_to(STUDIO_WINDOW, OPEN_IN_MAIN_WINDOW_EVENT, SentItem { item })
}

/// Whether `text` is one the shell keeps: not empty, and at most `LONGEST`.
fn fits(text: &str) -> bool {
    !text.is_empty() && text.len() <= LONGEST
}

fn lock<R: Runtime>(handle: &AppHandle<R>) -> MutexGuard<'_, Requests> {
    if handle.try_state::<AppWindowsState>().is_none() {
        handle.manage(AppWindowsState::default());
    }
    handle
        .state::<AppWindowsState>()
        .inner()
        .0
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
#[path = "app_windows_tests.rs"]
mod tests;
