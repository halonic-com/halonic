// Tests for studio.src-tauri.crates.command-waits.command-waits: each name
// starts with `command_waits_` until the trace check reads `cargo test`
// results.

use super::*;

#[test]
fn command_waits_a_wait_names_the_window_and_the_command() {
    assert_eq!(
        line("messenger", "engine_open", None),
        Ok("window \"messenger\" has waited more than 5 s on engine_open".to_owned())
    );
}

#[test]
fn command_waits_an_answer_says_after_how_long() {
    assert_eq!(
        line("messenger", "engine_open", Some(12_400)),
        Ok("engine_open answered window \"messenger\" after 12400 ms".to_owned())
    );
    assert!(line("inbox", "plugin:feedback|start", Some(LIMIT_MS)).is_ok());
    assert!(line("inbox", "fs_read", Some(MAX_WAIT_MS)).is_ok());
}

#[test]
fn command_waits_a_name_that_is_not_a_commands_is_refused() {
    let too_long = "a".repeat(MAX_NAME_LENGTH + 1);
    for name in [
        "",
        "engine open",
        "Engine_Open",
        "../secrets",
        "acme\\notes",
        "fs_read\nwindow \"main\" has waited",
        "engine_open(\"acme/notes\")",
        "caf\u{e9}",
        too_long.as_str(),
    ] {
        assert_eq!(
            line("main", name, None),
            Err(Refusal::InvalidCommand),
            "{name:?}"
        );
        assert_eq!(
            line("main", name, Some(9_000)),
            Err(Refusal::InvalidCommand),
            "{name:?}"
        );
    }
}

#[test]
fn command_waits_an_answer_within_the_limit_or_past_a_day_is_refused() {
    for took in [0, 1_200, LIMIT_MS - 1, MAX_WAIT_MS + 1, u64::MAX] {
        assert_eq!(
            line("main", "engine_open", Some(took)),
            Err(Refusal::InvalidTime),
            "{took}"
        );
    }
}

#[test]
fn command_waits_a_refusal_has_a_fixed_word() {
    assert_eq!(Refusal::InvalidCommand.kind(), "invalid_command");
    assert_eq!(Refusal::InvalidTime.kind(), "invalid_time");
    assert_eq!(Refusal::TooMany { first: true }.kind(), "too_many");
}

#[test]
fn command_waits_a_window_is_capped_for_the_rest_of_its_minute() {
    let mut cap = NoteCap::default();
    let start = Instant::now();
    for _ in 0..NOTES_PER_MINUTE {
        assert_eq!(cap.count("messenger", start), Ok(()));
    }
    assert_eq!(
        cap.count("messenger", start),
        Err(Refusal::TooMany { first: true })
    );
    assert_eq!(
        cap.count("messenger", start + Duration::from_secs(59)),
        Err(Refusal::TooMany { first: false })
    );
    // Another window has its own count.
    assert_eq!(cap.count("inbox", start), Ok(()));
    // A minute after the window's first note, it may note again.
    assert_eq!(cap.count("messenger", start + MINUTE), Ok(()));
}

#[test]
fn command_waits_the_left_out_line_names_only_the_window() {
    assert_eq!(
        left_out_line("inbox"),
        "window \"inbox\" noted more than 30 waits in a minute; the rest are left out"
    );
}
