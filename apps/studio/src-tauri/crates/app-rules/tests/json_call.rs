//! The rules as JSON (HAL-21575): every vector in `vectors.json`, the crate's
//! own test cases as requests, answered natively. `@halonicjs/adapter-app-rules`
//! runs the same file against the WebAssembly build, so both builds answer
//! the same. Requirement `app-rules.same-as-native`.

use halonic_app_rules::json_call::{answer, answer_bytes, answer_too_long};
use serde::Deserialize;
use serde_json::{Value, json};

#[derive(Deserialize)]
struct Vectors {
    vectors: Vec<Vector>,
}

#[derive(Deserialize)]
struct Vector {
    source: String,
    request: Value,
    answer: Value,
}

fn vectors() -> Vec<Vector> {
    serde_json::from_str::<Vectors>(include_str!("vectors.json"))
        .expect("vectors.json holds the vectors")
        .vectors
}

fn answered(request: &str) -> Value {
    serde_json::from_str(&answer(request)).expect("every answer is JSON")
}

#[test]
fn every_vector_answers_as_the_file_says() {
    let vectors = vectors();
    assert!(vectors.len() > 150, "the file lists the crate's cases");
    for vector in vectors {
        assert_eq!(
            answered(&vector.request.to_string()),
            vector.answer,
            "{}: {}",
            vector.source,
            vector.request
        );
    }
}

#[test]
fn a_record_at_its_limit_is_refused_through_json_too() {
    let padding = "a".repeat(1024 * 1024);
    let request = json!({ "rule": "record_location", "args": { "record": { "location": "/w", "padding": padding } } });
    assert_eq!(
        answered(&request.to_string())["refused"]["kind"],
        "invalid_record"
    );
}

#[test]
fn bytes_that_arent_text_and_a_request_too_long_are_bad_requests() {
    for text in [answer_bytes(&[0xff, 0xfe]), answer_too_long(16)] {
        let refused: Value = serde_json::from_str(&text).expect("JSON");
        assert_eq!(refused["refused"]["kind"], "bad_request", "{text}");
    }
    assert_eq!(
        answer_bytes(br#"{"rule":"is_item_id","args":{"text":"a"}}"#),
        r#"{"ok":true}"#
    );
}
