//! Requirement `studio.src-tauri.focused-apps`: a rail entry opens in one
//! window of its own on the workspace Studio's window asks for, and an item
//! of another sub-app goes back to Studio's window (HAL-22569).

use std::sync::{Arc, Mutex};

use serde_json::{Value, json};
use tauri::test::{MockRuntime, mock_builder};
use tauri::webview::WebviewWindowBuilder;
use tauri::{App, Listener, Manager, WebviewUrl};

use super::{
    OPEN_IN_MAIN_WINDOW_EVENT, WindowRequest, open_app_window, open_in_main_window,
    take_window_request,
};

const ACME: &str = "/work/acme";
const GLOBEX: &str = "/work/globex";

/// The shell on the mock runtime, with only the windows labelled `open`.
fn shell_with(open: &[&str]) -> App<MockRuntime> {
    let app = crate::shell(mock_builder())
        .build(tauri::generate_context!())
        .expect("the shell builds on the mock runtime");
    for label in open {
        WebviewWindowBuilder::new(&app, *label, WebviewUrl::default())
            .build()
            .expect("the window opens");
    }
    app
}

fn open_app(app: &App<MockRuntime>, name: &str, workspace: &str) -> Result<(), &'static str> {
    tauri::async_runtime::block_on(open_app_window(
        app.handle().clone(),
        name.to_owned(),
        workspace.to_owned(),
    ))
}

fn send_item(app: &App<MockRuntime>, item: &str) -> Result<(), &'static str> {
    tauri::async_runtime::block_on(open_in_main_window(app.handle().clone(), item.to_owned()))
}

/// What the page of the window labelled `label` takes on start.
fn take(app: &App<MockRuntime>, label: &str) -> Option<WindowRequest> {
    take_window_request(app.get_webview_window(label).expect("the window is open"))
}

#[test]
fn a_rail_entry_opens_its_own_window_on_the_workspace_asked_for() {
    let app = shell_with(&["main"]);
    open_app(&app, "runs", ACME).expect("opened");
    assert!(app.get_webview_window("runs").is_some());
    assert_eq!(
        take(&app, "runs"),
        Some(WindowRequest::Workspace(ACME.to_owned()))
    );
    assert_eq!(take(&app, "runs"), None);
}

#[test]
fn asking_again_brings_the_same_window_forward_without_loading_it_again() {
    let app = shell_with(&["main"]);
    open_app(&app, "runs", ACME).expect("opened");
    take(&app, "runs");
    open_app(&app, "runs", ACME).expect("brought forward");
    assert_eq!(take(&app, "runs"), None);
    assert_eq!(app.webview_windows().len(), 2);
}

#[test]
fn asking_for_another_workspace_loads_the_window_on_it() {
    let app = shell_with(&["main"]);
    open_app(&app, "library", ACME).expect("opened");
    take(&app, "library");
    open_app(&app, "library", GLOBEX).expect("switched");
    assert_eq!(
        take(&app, "library"),
        Some(WindowRequest::Workspace(GLOBEX.to_owned()))
    );
    assert_eq!(app.webview_windows().len(), 2);
}

#[test]
fn a_name_without_an_app_window_or_a_bad_workspace_is_refused() {
    let app = shell_with(&["main"]);
    assert_eq!(open_app(&app, "settings", ACME), Err("unknown_app"));
    assert_eq!(open_app(&app, "ask", ACME), Err("unknown_app"));
    assert_eq!(open_app(&app, "Runs", ACME), Err("unknown_app"));
    assert_eq!(open_app(&app, "runs", ""), Err("bad_workspace"));
    assert_eq!(
        open_app(&app, "runs", &"a".repeat(2049)),
        Err("bad_workspace")
    );
    assert_eq!(app.webview_windows().len(), 1);
}

#[test]
fn an_item_goes_to_an_open_studio_window_as_an_event() {
    let app = shell_with(&["main", "runs"]);
    let heard = Arc::new(Mutex::new(Vec::new()));
    let sink = Arc::clone(&heard);
    app.listen_any(OPEN_IN_MAIN_WINDOW_EVENT, move |event| {
        sink.lock()
            .expect("not poisoned")
            .push(event.payload().to_owned());
    });
    send_item(&app, "run:acme-7").expect("sent");
    let heard = heard.lock().expect("not poisoned").clone();
    assert_eq!(heard, vec![json!({ "item": "run:acme-7" }).to_string()]);
    assert_eq!(take(&app, "main"), None);
}

#[test]
fn an_item_waits_for_a_closed_studio_window_to_open() {
    let app = shell_with(&["runs"]);
    send_item(&app, "change:acme-3").expect("Studio opens");
    assert!(app.get_webview_window("main").is_some());
    assert_eq!(
        take(&app, "main"),
        Some(WindowRequest::Item("change:acme-3".to_owned()))
    );
    assert_eq!(take(&app, "main"), None);
}

#[test]
fn an_empty_item_is_refused() {
    let app = shell_with(&["runs"]);
    assert_eq!(send_item(&app, ""), Err("bad_item"));
    assert!(app.get_webview_window("main").is_none());
}

#[test]
fn a_closed_window_forgets_what_it_was_asked_for() {
    let app = shell_with(&["main"]);
    open_app(&app, "code", ACME).expect("opened");
    super::closed(app.handle(), "code");
    assert_eq!(take(&app, "code"), None);
}

fn capability(text: &str) -> Value {
    serde_json::from_str(text).expect("the capability")
}

const APP_WINDOWS: [&str; 7] = [
    "inbox",
    "messenger",
    "home",
    "code",
    "library",
    "runs",
    "changes",
];

#[test]
fn only_studios_window_may_open_an_app_window_and_only_app_windows_send_items() {
    let open = capability(include_str!("../capabilities/desktop-open-app-window.json"));
    assert_eq!(open["windows"], json!(["main"]));
    assert_eq!(open["permissions"], json!(["allow-open-app-window"]));
    let send = capability(include_str!(
        "../capabilities/desktop-open-in-main-window.json"
    ));
    assert_eq!(send["windows"], json!(APP_WINDOWS));
    assert_eq!(send["permissions"], json!(["allow-open-in-main-window"]));
    let take = capability(include_str!("../capabilities/desktop-window-request.json"));
    let mut windows = vec!["main"];
    windows.extend(APP_WINDOWS);
    assert_eq!(take["windows"], json!(windows));
    assert_eq!(take["permissions"], json!(["allow-take-window-request"]));
    for granted in [open, send, take] {
        assert_eq!(granted["local"], true);
        assert!(granted.get("remote").is_none());
    }
}

/// Every capability the Inbox's window has, each rail entry's own window has
/// too: their pages are Studio's page, so a Runs window that lacked one
/// couldn't open its workspace (HAL-22569).
#[test]
fn every_capability_of_the_inbox_window_also_grants_each_rail_entry_window() {
    let folder = concat!(env!("CARGO_MANIFEST_DIR"), "/capabilities");
    let mut checked = 0;
    for entry in std::fs::read_dir(folder).expect("the capabilities folder") {
        let path = entry.expect("a capability file").path();
        let text = std::fs::read_to_string(&path).expect("a readable capability");
        let granted = capability(&text);
        let windows = granted["windows"].as_array().cloned().unwrap_or_default();
        if !windows.contains(&json!("inbox")) {
            continue;
        }
        for label in APP_WINDOWS {
            assert!(windows.contains(&json!(label)), "{path:?} lacks {label}");
        }
        checked += 1;
    }
    // The engine, files, trust, runs and the rest: not only the three above.
    assert!(checked > 30, "{checked}");
}
