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
