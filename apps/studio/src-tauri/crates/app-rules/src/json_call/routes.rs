//! The route rules as JSON: the engine routes a page may call, and the
//! question before a risky inbox answer.

use serde::Deserialize;
use serde_json::{Map, Value, json};

use super::{RuleAnswer, args};
use crate::{Answer, Method, RiskyAnswer, engine_path, find_engine_route, is_item_id};

/// How a route answers: `"json"` or `"stream"`.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum AnswerArg {
    Json,
    Stream,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct EnginePath {
    route: String,
    answer: AnswerArg,
    #[serde(default)]
    params: Map<String, Value>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Text {
    text: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Risky {
    /// The agent host's status and body for the page's answer.
    status: u16,
    reply: Value,
    /// The page's own body, which the shell confirms.
    body: Value,
}

/// The answer to a route rule, or `None` when `rule` isn't one.
pub(super) fn run(rule: &str, raw: &Value) -> Option<RuleAnswer> {
    let answer = match rule {
        "engine_path" => args::<EnginePath>(rule, raw).and_then(engine_call),
        "is_item_id" => args::<Text>(rule, raw).map(|Text { text }| is_item_id(&text).into()),
        "risky_answer" => args::<Risky>(rule, raw).map(risky_answer),
        _ => return None,
    };
    Some(answer)
}

/// `{"method", "path"}` for a route and its params; `unknown_route`, or
/// `bad_param` naming the param (never its value), when refused.
fn engine_call(call: EnginePath) -> RuleAnswer {
    let answer = match call.answer {
        AnswerArg::Json => Answer::Json,
        AnswerArg::Stream => Answer::Stream,
    };
    let Some(route) = find_engine_route(&call.route, answer) else {
        return Err(json!({
            "kind": "unknown_route",
            "message": "a page may call only the engine routes the shell lists",
        }));
    };
    let path = engine_path(route, &call.params).map_err(
        |bad| json!({ "kind": "bad_param", "param": bad.param, "message": bad.message }),
    )?;
    let method = match route.method {
        Method::Get => "GET",
        Method::Post => "POST",
    };
    Ok(json!({ "method": method, "path": path }))
}

/// `{"question", "confirmedBody"}` when the host asks to confirm the answer,
/// or null when it doesn't and the page gets the reply as it is.
fn risky_answer(risky: Risky) -> Value {
    match RiskyAnswer::of(risky.status, &risky.reply) {
        Some(ask) => json!({
            "question": ask.question(),
            "confirmedBody": ask.confirmed_body(&risky.body),
        }),
        None => Value::Null,
    }
}
