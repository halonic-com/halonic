// Tests for studio.src-tauri.command-wait-note: each name starts with
// `command_wait_note_` until the trace check reads `cargo test` results.

use std::cell::RefCell;

use halonic_command_waits::NOTES_PER_MINUTE;

use super::*;

/// Sends one note and returns its answer; the lines it wrote go to `log`.
fn send(
    notes: &WaitNotes,
    log: &RefCell<Vec<String>>,
    command: &str,
    answered_after_ms: Option<u64>,
) -> Result<(), &'static str> {
    note(
        notes,
        "messenger",
        command,
        answered_after_ms,
        Instant::now(),
        |line| log.borrow_mut().push(line),
    )
}

#[test]
fn command_wait_note_a_wait_and_its_answer_each_write_one_line() {
    let notes = WaitNotes::default();
    let log = RefCell::new(Vec::new());

    assert_eq!(send(&notes, &log, "engine_open", None), Ok(()));
    assert_eq!(send(&notes, &log, "engine_open", Some(12_400)), Ok(()));

    assert_eq!(
        *log.borrow(),
        [
            "window \"messenger\" has waited more than 5 s on engine_open",
            "engine_open answered window \"messenger\" after 12400 ms",
        ]
    );
}

#[test]
fn command_wait_note_a_refused_note_writes_nothing() {
    let notes = WaitNotes::default();
    let log = RefCell::new(Vec::new());

    for name in ["", "../secrets", "engine open", "acme\\notes"] {
        assert_eq!(
            send(&notes, &log, name, None),
            Err("invalid_command"),
            "{name:?}"
        );
    }
    // A command that answered within the limit gets no line.
    assert_eq!(
        send(&notes, &log, "engine_open", Some(1_200)),
        Err("invalid_time")
    );
    assert_eq!(
        send(&notes, &log, "engine_open", Some(86_400_001)),
        Err("invalid_time")
    );

    assert!(log.borrow().is_empty(), "{:?}", log.borrow());
}

#[test]
fn command_wait_note_past_the_cap_one_line_says_the_rest_are_left_out() {
    let notes = WaitNotes::default();
    let log = RefCell::new(Vec::new());

    for _ in 0..NOTES_PER_MINUTE {
        assert_eq!(send(&notes, &log, "fs_read", None), Ok(()));
    }
    assert_eq!(send(&notes, &log, "fs_read", None), Err("too_many"));
    assert_eq!(send(&notes, &log, "fs_read", None), Err("too_many"));

    let log = log.borrow();
    assert_eq!(log.len(), NOTES_PER_MINUTE as usize + 1);
    assert_eq!(
        log.last().map(String::as_str),
        Some("window \"messenger\" noted more than 30 waits in a minute; the rest are left out")
    );
}

#[test]
fn command_wait_note_keeps_its_count_in_the_shells_state() {
    let app = crate::shell(tauri::test::mock_builder())
        .build(tauri::generate_context!())
        .expect("the shell builds on the mock runtime");
    let window = crate::window::open(&app).expect("the app window opens");

    let answer = tauri::async_runtime::block_on(command_wait_note(
        window.clone(),
        "engine_open".to_owned(),
        None,
    ));

    assert_eq!(answer, Ok(()));
    assert!(app.try_state::<WaitNotes>().is_some());
    let refused =
        tauri::async_runtime::block_on(command_wait_note(window, "../secrets".to_owned(), None));
    assert_eq!(refused, Err("invalid_command"));
}

#[test]
fn command_wait_note_granted_to_the_app_windows_only_and_never_served() {
    let capability: serde_json::Value = serde_json::from_str(include_str!(
        "../capabilities/desktop-command-wait-note.json"
    ))
    .expect("the capability");
    assert_eq!(capability["local"], true);
    assert!(capability.get("remote").is_none());
    assert_eq!(
        capability["windows"],
        serde_json::json!([
            "main",
            "inbox",
            "messenger",
            "home",
            "code",
            "library",
            "runs",
            "changes"
        ])
    );
    assert_eq!(
        capability["permissions"],
        serde_json::json!(["allow-command-wait-note"])
    );
}
