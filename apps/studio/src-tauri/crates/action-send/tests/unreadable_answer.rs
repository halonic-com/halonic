//! Requirement `studio.src-tauri.crates.action-send.action-send`.
//!
//! A `2xx` answer whose body isn't JSON, such as a proxy's HTML page: a
//! `GET` step that keeps fields marks it `unusable: "unreadable"`, so Studio
//! records the check as failed, while a write, which has already happened,
//! still succeeds (HAL-22484).

mod support;

use halonic_action_send::{Answer, SendResult, Unusable};
use serde_json::{Map, Value, json};
use support::{FakeDialogs, FakeKeychain, FakeLog, FakeNetwork, routes, send_with, succeeded};

fn read_run() -> Value {
    json!({ "definition": "acme.read-run", "version": 1, "step": 1,
            "placeholders": { "owner": "acme", "repo": "app", "runId": "123456" } })
}

fn add_key() -> Value {
    json!({ "definition": "acme.add-key", "version": 1, "step": 1,
            "placeholders": { "owner": "acme", "repo": "app" }, "body": { "title": "deploy" } })
}

/// A `200` that a proxy's sign-in page answers with, and one that says it's
/// JSON but doesn't parse.
fn unreadable_answers() -> [Answer; 2] {
    let html = Answer {
        status: 200,
        content_type: Some("text/html; charset=utf-8".to_owned()),
        body: b"<html><body>Sign in to the acme proxy</body></html>".to_vec(),
        ..Answer::default()
    };
    let broken_json = Answer {
        status: 200,
        content_type: Some("application/json".to_owned()),
        body: b"{\"status\": \"completed\"".to_vec(),
        ..Answer::default()
    };
    [html, broken_json]
}

fn send(request: Value, answer: Answer, dialogs: &FakeDialogs) -> (SendResult, FakeLog) {
    let log = FakeLog::default();
    let result = send_with(
        &routes(),
        &FakeNetwork::answering(Ok(answer)),
        &FakeKeychain::signed_in(),
        dialogs,
        &log,
        request,
    );
    (result, log)
}

#[test]
fn a_check_whose_answer_isnt_json_is_unreadable_with_nothing_kept() {
    for answer in unreadable_answers() {
        let (result, log) = send(read_run(), answer, &FakeDialogs::answering(true));
        assert_eq!(
            result,
            SendResult::Answered {
                status: 200,
                kept: Map::new(),
                error: None,
                unusable: Some(Unusable::Unreadable),
            }
        );
        let page = serde_json::to_value(&result).expect("serializes");
        assert_eq!(page["unusable"], json!("unreadable"));
        assert!(page.get("error").is_none(), "{page}");
        assert!(
            log.lines()
                .iter()
                .any(|line| line.contains("couldn't be read")),
            "{:?}",
            log.lines()
        );
    }
}

#[test]
fn a_write_whose_answer_isnt_json_keeps_nothing_and_still_succeeds() {
    for answer in unreadable_answers() {
        let typed = FakeDialogs::typing(Some((None, vec![("key", "ssh-ed25519 acme")])));
        let (result, _) = send(add_key(), answer, &typed);
        assert_eq!(result, succeeded(200, Map::new()));
    }
}
