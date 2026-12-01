//! The bodies the shell sends to the agent host and the JSON answers it
//! reads back, each kept within a limit.

use halonic_agent_host::{Method, Route};
use serde_json::Value;
use tauri_plugin_http::reqwest;

use super::{HostAnswer, HostRefusal};

/// The longest JSON answer or stream line the shell reads. The host's own
/// limits are far below it; this only keeps a broken host from filling
/// the shell's memory.
pub(super) const ANSWER_LIMIT: usize = 16 * 1024 * 1024;

/// The bytes a route sends: none for a GET, and the body as JSON for a
/// POST, `{}` when there is none or it is `null`. A GET given a body is
/// refused rather than sent without it.
pub(super) fn request_body(
    route: Route,
    body: Option<Value>,
) -> Result<Option<Vec<u8>>, HostRefusal> {
    let body = body.filter(|body| !body.is_null());
    match route.method {
        Method::Get if body.is_some() => Err(HostRefusal::new(
            "io",
            "a GET route of the agent host takes no body",
        )),
        Method::Get => Ok(None),
        Method::Post => {
            let body = body.unwrap_or_else(|| Value::Object(serde_json::Map::new()));
            serde_json::to_vec(&body)
                .map(Some)
                .map_err(|error| HostRefusal::new("io", error))
        }
    }
}

/// Reads a whole JSON answer, up to [`ANSWER_LIMIT`]. An answer that is
/// larger or breaks off is an `io` refusal, so a cut-off answer can't pass
/// for the host's whole answer.
pub(super) async fn read_answer(
    mut response: reqwest::Response,
) -> Result<HostAnswer, HostRefusal> {
    let status = response.status().as_u16();
    let mut bytes = Vec::new();
    loop {
        let chunk = match response.chunk().await {
            Ok(Some(chunk)) => chunk,
            Ok(None) => break,
            Err(_) => return Err(HostRefusal::new("io", "the agent host's answer broke off")),
        };
        if bytes.len() + chunk.len() > ANSWER_LIMIT {
            return Err(HostRefusal::new(
                "io",
                "the agent host's answer is larger than Studio takes (16 MiB)",
            ));
        }
        bytes.extend_from_slice(&chunk);
    }
    if bytes.is_empty() {
        return Ok(HostAnswer {
            status,
            body: Value::Null,
        });
    }
    let body = serde_json::from_slice(&bytes)
        .map_err(|_| HostRefusal::new("io", "the agent host's answer isn't JSON"))?;
    Ok(HostAnswer { status, body })
}
