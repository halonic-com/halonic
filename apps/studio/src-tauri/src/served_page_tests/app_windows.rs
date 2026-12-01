//! Requirement `studio.src-tauri.focused-apps`: each rail entry's own window
//! reaches the commands Studio's page calls, as the Inbox's does, while a
//! window the shell doesn't know is still refused (HAL-22569).

use serde_json::json;
use tauri::WebviewUrl;
use tauri::webview::WebviewWindowBuilder;

use super::{CONNECT_PAGE, invoke};
use crate::shell;

/// The labels of the rail entries' own windows.
const RAIL_WINDOWS: [&str; 5] = ["home", "code", "library", "runs", "changes"];

#[test]
fn a_rail_entry_window_may_call_what_the_inbox_window_may() {
    let app = shell(tauri::test::mock_builder())
        .build(tauri::generate_context!())
        .expect("the shell builds on the mock runtime");
    for label in RAIL_WINDOWS {
        let window = WebviewWindowBuilder::new(&app, label, WebviewUrl::default())
            .build()
            .expect("the window opens");
        let answer = invoke(&window, CONNECT_PAGE, "system_region", json!({}));
        assert!(answer.is_ok(), "{label}: {answer:?}");
    }
    let stranger = WebviewWindowBuilder::new(&app, "other", WebviewUrl::default())
        .build()
        .expect("the window opens");
    let Err(refusal) = invoke(&stranger, CONNECT_PAGE, "system_region", json!({})) else {
        panic!("a window no capability names must be refused");
    };
    assert!(refusal.to_string().contains("not allowed"), "{refusal}");
}

#[test]
fn the_runs_window_may_save_a_runs_file_and_the_inbox_window_may_not() {
    // Save… on a run's file reaches its command from the Runs window, which
    // refuses the workspace because no folder is opened yet; the Inbox shows
    // no run page, so it never gets the save dialog.
    let app = shell(tauri::test::mock_builder())
        .build(tauri::generate_context!())
        .expect("the shell builds on the mock runtime");
    let save = json!({"workspace": ".", "runId": "r1", "hash": "0".repeat(64)});
    let runs = WebviewWindowBuilder::new(&app, "runs", WebviewUrl::default())
        .build()
        .expect("the window opens");
    let refusal = invoke(&runs, CONNECT_PAGE, "run_file_save", save.clone())
        .expect_err("no folder is opened yet");
    assert_eq!(refusal["kind"], "folder_not_open", "{refusal}");
    let inbox = WebviewWindowBuilder::new(&app, "inbox", WebviewUrl::default())
        .build()
        .expect("the window opens");
    let Err(refusal) = invoke(&inbox, CONNECT_PAGE, "run_file_save", save) else {
        panic!("the Inbox's window must not save a run's file");
    };
    assert!(refusal.to_string().contains("not allowed"), "{refusal}");
}
