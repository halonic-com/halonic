//! Requirement `studio.src-tauri.feedback-permission`.

use halonic_screen_still::{Access, StillError};
use serde_json::{Value, json};
use tauri::test::{MockRuntime, mock_builder};
use tauri::webview::WebviewWindowBuilder;
use tauri::{App, Manager, WebviewUrl};

use super::permission::{
    PERMISSION_WINDOW, access_answer, page_state, permission_request, permission_settings,
};
use super::{Shown, shown_for};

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

/// The commands only the explainer may reach.
const EXPLAINER_PERMISSIONS: [&str; 2] = [
    "feedback:allow-permission-request",
    "feedback:allow-permission-settings",
];

#[test]
fn only_the_explainer_window_is_granted_its_two_commands_and_never_served() {
    let folder = concat!(env!("CARGO_MANIFEST_DIR"), "/capabilities");
    let mut granting = Vec::new();
    for entry in std::fs::read_dir(folder).expect("the capabilities folder") {
        let path = entry.expect("a capability file").path();
        let text = std::fs::read_to_string(&path).expect("a readable capability");
        if EXPLAINER_PERMISSIONS
            .iter()
            .any(|permission| text.contains(permission))
        {
            granting.push(path.file_name().map(|name| name.to_owned()));
        }
    }
    assert_eq!(
        granting,
        vec![Some("desktop-feedback-permission.json".into())]
    );
    let explainer: Value = serde_json::from_str(include_str!(
        "../capabilities/desktop-feedback-permission.json"
    ))
    .expect("the capability is JSON");
    assert_eq!(explainer["local"], true);
    assert!(explainer.get("remote").is_none(), "{explainer}");
    assert_eq!(explainer["windows"], json!([PERMISSION_WINDOW]));
    assert_eq!(
        explainer["permissions"],
        json!([
            "feedback:allow-permission-request",
            "feedback:allow-permission-settings",
            "feedback:allow-end",
            "feedback:allow-without-screenshot"
        ])
    );
}

#[test]
fn every_other_window_is_refused_even_if_a_capability_granted_it() {
    let others = ["main", "inbox", "messenger", "ask", "feedback-unavailable"];
    let app = app_with(&others);
    for label in others {
        let window = app.get_webview_window(label).expect("the window is open");
        assert_eq!(
            tauri::async_runtime::block_on(permission_request(window.clone())).err(),
            Some("not_the_permission_window"),
            "{label}"
        );
        assert_eq!(
            permission_settings(window).err(),
            Some("not_the_permission_window"),
            "{label}"
        );
    }
}

#[test]
fn the_explainer_asks_macos_only_while_it_has_focus() {
    let app = app_with(&[PERMISSION_WINDOW]);
    // The mock runtime's windows are never focused, as a window behind
    // another app isn't: a script there can't bring up the prompt.
    let explainer = app
        .get_webview_window(PERMISSION_WINDOW)
        .expect("the window is open");
    assert_eq!(
        tauri::async_runtime::block_on(permission_request(explainer)).err(),
        Some("not_focused")
    );
}

/// Elsewhere there is no Screen Recording setting to open.
#[cfg(not(target_os = "macos"))]
#[test]
fn elsewhere_opening_the_settings_does_nothing() {
    let app = app_with(&[PERMISSION_WINDOW]);
    let explainer = app
        .get_webview_window(PERMISSION_WINDOW)
        .expect("the window is open");
    assert_eq!(permission_settings(explainer), Ok(()));
}

#[test]
fn granted_means_usable_now_and_anything_else_is_not_granted() {
    assert_eq!(access_answer(Access::Granted), "granted");
    assert_eq!(access_answer(Access::NotGranted), "not_granted");
}

/// The JSON after `= ` in the script, without its `;`.
fn state_of(script: &str) -> Value {
    let json = script
        .strip_prefix("window.__HALONIC_FEEDBACK_PERMISSION__ = ")
        .and_then(|rest| rest.strip_suffix(';'))
        .expect("the script sets the page's state");
    serde_json::from_str(json).expect("the state is JSON")
}

#[test]
fn the_page_gets_the_hint_and_the_shortcut_as_json_only() {
    assert_eq!(
        state_of(&page_state(true, Some("super+alt+KeyF"))),
        json!({ "asked": true, "shortcut": "super+alt+KeyF" })
    );
    assert_eq!(
        state_of(&page_state(false, None)),
        json!({ "asked": false, "shortcut": null })
    );
    // A shortcut is only read back as text, never run as script.
    let odd = "\"};alert(1);//\n";
    assert_eq!(
        state_of(&page_state(false, Some(odd))),
        json!({ "asked": false, "shortcut": odd })
    );
}

#[test]
fn a_press_without_screen_recording_opens_the_explainer_not_the_unavailable_window() {
    let no_permission = shown_for(Some(&StillError::NoPermission));
    assert_eq!(no_permission, Shown::Explainer);
    assert_eq!(no_permission.refusal(), "no_permission");
    let unavailable = shown_for(Some(&StillError::Unavailable));
    assert_eq!(unavailable, Shown::Unavailable);
    assert_eq!(unavailable.refusal(), "unavailable");
    let failed = shown_for(Some(&StillError::Failed("CGBitmapContextCreate".into())));
    assert_eq!(failed.refusal(), "failed");
    assert_eq!(shown_for(None).refusal(), "failed");
}
