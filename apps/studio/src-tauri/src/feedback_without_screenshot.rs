//! "Send without a screenshot" (HAL-22275, sketch on HAL-18562 §4). Where
//! a press can take no still, the window that says capture isn't available
//! and the Screen Recording explainer offer to send the feedback without
//! one. The Send feedback dialog still shows in the Studio window where the
//! shortcut was pressed, as it does with a screenshot (HAL-19528): the small
//! window only signals the shell, which tells that one window. Nothing goes
//! back to the small window, and the event carries nothing.

use tauri::{AppHandle, Emitter, Manager, Runtime, Webview};

use super::held::UNAVAILABLE_WINDOW;
use super::permission::PERMISSION_WINDOW;
use super::{finish, held, log};

/// The event the Studio window whose press was refused hears, with no
/// payload: its page then shows the Send feedback dialog without a crop.
pub const WITHOUT_SCREENSHOT_EVENT: &str = "feedback://without-screenshot";

/// Whether `label` is one of the two windows that offer "Send without a
/// screenshot". The label is the calling webview's, as Tauri gives it,
/// never one the page sends.
fn offering_window(label: &str) -> bool {
    label == UNAVAILABLE_WINDOW || label == PERMISSION_WINDOW
}

/// The small window's "Send without a screenshot". Closes the small
/// windows, focuses the Studio window whose press was refused and sends it
/// `feedback://without-screenshot`, to that window only. The window is
/// taken out of what is held, so a second call answers `gone` and does
/// nothing. Refused as `not_a_feedback_window` for any other caller,
/// leaving what is held alone, and as `gone` when no press was refused or
/// that window has closed, which ends the feedback.
#[tauri::command]
pub fn without_screenshot<R: Runtime>(webview: Webview<R>) -> Result<(), &'static str> {
    if !offering_window(webview.label()) {
        return Err("not_a_feedback_window");
    }
    let app = webview.app_handle().clone();
    let refused = held(&app).take_refused();
    let Some(pressed) = refused else {
        return Err("gone");
    };
    finish(&app);
    tell_pressed_window(&app, &pressed)
}

/// Brings the window `label` forward and sends it the event; `gone` when
/// that window has closed.
fn tell_pressed_window<R: Runtime>(app: &AppHandle<R>, label: &str) -> Result<(), &'static str> {
    let Some(window) = app.get_webview_window(label) else {
        return Err("gone");
    };
    if let Err(error) = window.set_focus() {
        log(format!("{label} didn't come forward: {error}"));
    }
    app.emit_to(label, WITHOUT_SCREENSHOT_EVENT, ())
        .map_err(|error| {
            log(format!(
                "{label} wasn't told to send without a screenshot: {error}"
            ));
            "failed"
        })
}
