//! The native sandbox choice on Windows (HAL-21778): the
//! `agent_host_sandbox_choice_native` command. Where the harnesses' host
//! runs in Halonic's WSL distro, its choice lists only `srt-wsl`, and when
//! that host doesn't start the page has no choice at all. The messaging host
//! beside the shell runs natively, so it answers for native `srt` ("Sandbox
//! for Windows"); the page puts the two answers together.
//!
//! The command has its own way to the messaging host rather than one more
//! path rule in `host_serving`: `GET /v1/sandbox/choice` from the page still
//! goes to the harnesses' host. It starts the messaging host when none runs,
//! whether or not the harnesses' host is up, so a distro host that is down
//! doesn't take the native answer with it.

use halonic_agent_host::Answer;
use tauri::{AppHandle, Runtime};

use super::messaging::running_messaging_host;
use super::{HostAnswer, HostRefusal, named_route, read_answer, send_to};

/// The messaging host's one sandbox route, which only reads (requirement
/// `agent-host.messaging-only`).
const CHOICE: &str = "GET /v1/sandbox/choice";

/// The messaging host's answer to `GET /v1/sandbox/choice`, or `None` where
/// no messaging host is wanted: there the harnesses' host runs beside the
/// shell and its own choice is the native one.
#[tauri::command]
pub async fn agent_host_sandbox_choice_native<R: Runtime>(
    app: AppHandle<R>,
) -> Result<Option<HostAnswer>, HostRefusal> {
    let route = named_route(CHOICE, Answer::Json)?;
    let Some(handshake) = running_messaging_host(&app).await? else {
        return Ok(None);
    };
    let response = send_to(&app, &handshake, route, None).await?;
    read_answer(response).await.map(Some)
}
