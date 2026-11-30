//! Requirement `studio.src-tauri.feedback-without-screenshot`.

use std::time::Instant;

use halonic_screen_still::Still;
use serde_json::{Value, json};
use tauri::test::{MockRuntime, mock_builder};
use tauri::webview::WebviewWindowBuilder;
use tauri::{App, Manager, Webview, WebviewUrl};

use super::FeedbackCapture;
use super::held::{Held, UNAVAILABLE_WINDOW};
use super::permission::PERMISSION_WINDOW;
use super::without_screenshot::without_screenshot;

fn app_with(labels: &[&str]) -> App<MockRuntime> {
    let app = crate::shell(mock_builder())
        .build(tauri::generate_context!())
        .expect("the shell builds on the mock runtime");
    for label in labels {
        WebviewWindowBuilder::new(&app, *label, WebviewUrl::default())
            .build()
            .expect("the window opens");
    }
    app
}

fn webview(app: &App<MockRuntime>, label: &str) -> Webview<MockRuntime> {
    let window = app.get_webview_window(label).expect("the window is open");
    let webview: &Webview<MockRuntime> = window.as_ref();
    webview.clone()
}

/// Remembers `label` as the window whose press was refused, as `start` does.
fn refuse(app: &App<MockRuntime>, label: &str) {
    let state = app.state::<FeedbackCapture>();
    state.held.lock().expect("not poisoned").refuse(label);
}

fn take_refused(app: &App<MockRuntime>) -> Option<String> {
    let state = app.state::<FeedbackCapture>();
    let mut held = state.held.lock().expect("not poisoned");
    held.take_refused()
}

#[test]
fn the_refused_window_is_given_once_and_a_new_press_or_the_end_forgets_it() {
    let mut held = Held::default();
    held.refuse("main");
    held.refuse("inbox");
    assert_eq!(held.take_refused().as_deref(), Some("inbox"));
    assert_eq!(held.take_refused(), None);
    held.refuse("main");
    held.clear();
    assert_eq!(held.take_refused(), None);
    held.refuse("main");
    let still = Still {
        width: 1,
        height: 1,
        rgba: vec![0; 4],
    };
    held.hold(still, "main", Instant::now());
    assert_eq!(held.take_refused(), None);
}

#[test]
fn only_the_two_small_windows_may_call_it_and_another_caller_leaves_the_window_remembered() {
    let others = ["main", "inbox", "messenger", "ask", "other"];
    let app = app_with(&others);
    refuse(&app, "main");
    for label in others {
        assert_eq!(
            without_screenshot(webview(&app, label)).err(),
            Some("not_a_feedback_window"),
            "{label}"
        );
    }
    assert_eq!(take_refused(&app).as_deref(), Some("main"));
}

#[test]
fn with_no_refused_press_it_answers_gone_and_does_nothing() {
    let app = app_with(&[UNAVAILABLE_WINDOW, PERMISSION_WINDOW]);
    for label in [UNAVAILABLE_WINDOW, PERMISSION_WINDOW] {
        assert_eq!(without_screenshot(webview(&app, label)).err(), Some("gone"));
    }
}

#[test]
fn it_tells_the_refused_window_once_and_a_second_call_answers_gone() {
    let app = app_with(&["main", PERMISSION_WINDOW]);
    refuse(&app, "main");
    let caller = webview(&app, PERMISSION_WINDOW);
    assert_eq!(without_screenshot(caller.clone()), Ok(()));
    assert_eq!(take_refused(&app), None);
    assert_eq!(without_screenshot(caller).err(), Some("gone"));
}

#[test]
fn when_the_refused_window_has_closed_it_answers_gone_and_ends_the_feedback() {
    let app = app_with(&[UNAVAILABLE_WINDOW]);
    refuse(&app, "main");
    assert_eq!(
        without_screenshot(webview(&app, UNAVAILABLE_WINDOW)).err(),
        Some("gone")
    );
    assert_eq!(take_refused(&app), None);
}

#[test]
fn only_the_two_small_windows_are_granted_it_and_nobody_may_emit() {
    let folder = concat!(env!("CARGO_MANIFEST_DIR"), "/capabilities");
    let mut granting = Vec::new();
    for entry in std::fs::read_dir(folder).expect("the capabilities folder") {
        let path = entry.expect("a capability file").path();
        let text = std::fs::read_to_string(&path).expect("a readable capability");
        assert!(
            [
                "core:event:allow-emit",
                "core:event:default",
                "core:default"
            ]
            .iter()
            .all(|emitting| !text.contains(emitting)),
            "{path:?} lets a page emit events"
        );
        if text.contains("feedback:allow-without-screenshot") {
            let capability: Value = serde_json::from_str(&text).expect("the capability is JSON");
            granting.push(capability["windows"].clone());
        }
    }
    granting.sort_by_key(|windows| windows.to_string());
    assert_eq!(
        granting,
        vec![json!([PERMISSION_WINDOW]), json!([UNAVAILABLE_WINDOW])]
    );
}
