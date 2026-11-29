//! The rules as JSON (HAL-21575): one request in, one answer out. The
//! WebAssembly build answers through it (see `exports.rs`), and the native
//! tests run the same vectors through it, so both builds answer the same.
//!
//! A request is `{"rule": "<name>", "args": {…}}`. The answer is
//! `{"ok": <value>}`, or `{"refused": {"kind": …, "message": …}}` when the
//! rule refuses or the request is malformed (`bad_request`). A call never
//! answers part of a value.

mod records;
mod routes;
mod trust;

use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

use crate::refusal::TrustRefusal;

/// What one rule answers: the value, or the refusal as the answer shows it.
type RuleAnswer = Result<Value, Value>;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    rule: String,
    #[serde(default)]
    args: Value,
}

/// The answer to a request given as bytes: `bad_request` when they aren't
/// UTF-8 text.
pub fn answer_bytes(request: &[u8]) -> String {
    match std::str::from_utf8(request) {
        Ok(text) => answer(text),
        Err(_) => respond(Err(bad_request("the request isn't UTF-8 text"))),
    }
}

/// The answer to a request longer than the `limit` the caller reads.
pub fn answer_too_long(limit: usize) -> String {
    respond(Err(bad_request(format!(
        "a request may hold at most {limit} bytes"
    ))))
}

/// The answer to one request, as JSON text.
pub fn answer(request: &str) -> String {
    let answer = serde_json::from_str::<Request>(request)
        .map_err(|error| {
            bad_request(format!(
                "the request isn't a rule call: {}",
                without_position(&error)
            ))
        })
        .and_then(|request| run(&request.rule, request.args));
    respond(answer)
}

/// A parse error without its line and column, so the answer doesn't depend
/// on how the caller wrote the request (key order, spaces), only on what it
/// holds.
fn without_position(error: &serde_json::Error) -> String {
    let text = error.to_string();
    match text.rsplit_once(" at line ") {
        Some((message, _)) if error.line() > 0 => message.to_owned(),
        _ => text,
    }
}

fn respond(answer: RuleAnswer) -> String {
    let wrapped = match answer {
        Ok(value) => json!({ "ok": value }),
        Err(refusal) => json!({ "refused": refusal }),
    };
    wrapped.to_string()
}

fn run(rule: &str, args: Value) -> RuleAnswer {
    trust::run(rule, &args)
        .or_else(|| records::run(rule, &args))
        .or_else(|| routes::run(rule, &args))
        .unwrap_or_else(|| Err(bad_request(format!("there is no rule {rule:?}"))))
}

/// A request the rules can't read: unknown, or with args of the wrong shape.
fn bad_request(message: impl Into<String>) -> Value {
    refused(&TrustRefusal::new("bad_request", message))
}

/// A refusal as the answer shows it.
fn refused(refusal: &TrustRefusal) -> Value {
    serde_json::to_value(refusal).unwrap_or_else(|_| json!({ "kind": refusal.kind() }))
}

/// A rule's args, read into its own type: `bad_request` when they don't fit.
fn args<T: DeserializeOwned>(rule: &str, args: &Value) -> Result<T, Value> {
    T::deserialize(args).map_err(|error| bad_request(format!("{rule}: {error}")))
}

/// A value as the answer shows it.
fn value(value: impl serde::Serialize) -> RuleAnswer {
    serde_json::to_value(value).map_err(|error| bad_request(error.to_string()))
}
