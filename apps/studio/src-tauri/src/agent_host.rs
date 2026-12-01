//! The `agent_host_*` commands (HAL-4878): the page's way to the agent host
//! (`crates/agent-host`), which runs the sandbox, the bridge and the
//! harnesses. The shell starts one host for the profile on first use, and
//! a new one if it has exited. The page names a route of the host's table,
//! never a URL, and the shell makes the call: the host refuses requests
//! from web pages, and its launch token stays in the shell.
//!
//! On Windows, where the harnesses' host runs in Halonic's WSL distro, a
//! second host beside the shell serves the messaging's routes
//! (`agent_host_messaging.rs`); the page doesn't know which host answers.
//!
//! The page names each stream it opens with an id of its own, so it can
//! end the stream before the host has answered. The shell ends every
//! stream of a page that reloads or closes (`end_page_streams`): such a
//! page can't end them itself, and a quiet stream would stay open in the
//! host for as long as the shell runs.

use std::process::Command;
use std::sync::Mutex;
use std::time::Duration;

use halonic_agent_host::parts::PartLocks;
use halonic_agent_host::{AgentHost, Answer, Handshake, Method, Route, find_route};
use serde::Serialize;
use serde_json::Value;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, Runtime, Webview};
use tauri_plugin_http::reqwest;

use crate::page_streams::{OpenRefusal, PageStreams, StreamKey};

#[path = "agent_host_choice.rs"]
mod choice;
pub use choice::{host_runs_beside_shell, host_runs_in_distro};

#[path = "agent_host_start.rs"]
mod start;
use start::running_host;

#[path = "agent_host_start_checks.rs"]
mod start_checks;
use start_checks::StartChecks;

#[path = "agent_host_messaging.rs"]
mod messaging;

#[path = "agent_host_updates.rs"]
pub mod updates;

#[path = "agent_host_runtime.rs"]
pub mod runtime;
use runtime::RuntimeUpdateKept;

#[path = "agent_host_choice_save.rs"]
pub mod choice_save;

#[path = "agent_host_choice_native.rs"]
pub mod choice_native;

#[path = "agent_host_workspace_location.rs"]
pub mod workspace_location;
use workspace_location::WorkspaceMounts;

#[path = "agent_host_unfenced_allow.rs"]
mod unfenced_allow;

#[path = "agent_host_remote_asks.rs"]
mod remote_asks;

#[path = "agent_host_paperclip_key.rs"]
pub mod paperclip_key;

#[path = "agent_host_risky_answer.rs"]
mod risky_answer;

#[path = "agent_host_stream_lines.rs"]
mod stream_lines;

#[path = "agent_host_life.rs"]
mod life;
pub use life::{end_page_streams, host_answers, start_host_at_launch, stop_host};
// Only Windows has a WSL setup to start the host after.
#[cfg(windows)]
pub use life::start_host_after_setup;

#[path = "agent_host_refusal.rs"]
mod refusal;
pub use refusal::HostRefusal;
use refusal::{poisoned, unavailable};

#[path = "agent_host_window_routes.rs"]
mod window_routes;
use window_routes::window_may_call;

#[path = "agent_host_progress.rs"]
pub mod progress;
use progress::StartProgress;
pub use progress::page_loaded;
#[cfg(desktop)]
pub use progress::since_page_loaded;

/// How long the host may take to unpack its files and serve. The installer's
/// wait for `started-<version>` (windows/installer.nsi, `WaitForStartOrGoBack`)
/// must stay well above this.
const START_WAIT: Duration = Duration::from_secs(60);

/// The longest JSON answer or stream line the shell reads. The host's own
/// limits are far below it; this only keeps a broken host from filling
/// the shell's memory.
const ANSWER_LIMIT: usize = 16 * 1024 * 1024;

/// How long a JSON route may take, its answer included. The slowest, such
/// as a sandbox check or closing a bridge, take seconds; this only keeps a
/// hung host from holding the page's call forever.
const REQUEST_TIMEOUT: Duration = Duration::from_secs(120);

/// How long connecting to the host on loopback may take. A stream has no
/// other limit: it may stay quiet for as long as its run or session lasts.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

/// Makes the command that starts the host. Tests pass a stand-in's.
#[cfg(test)]
type HostCommand = Box<dyn Fn() -> Command + Send + Sync>;

/// Makes the command that starts the host in the distro, given the port of
/// the relay in front of it. Tests pass a stand-in's.
type DistroCommand = Box<dyn Fn(u16) -> Command + Send + Sync>;

/// How the shell starts a host.
#[derive(Default)]
enum Launch {
    /// The real hosts: the sandbox choice picks the local one or the one in
    /// Halonic's WSL distro.
    #[default]
    Real,
    /// A stand-in for the local host, for tests.
    #[cfg(test)]
    Local(HostCommand),
    /// A stand-in for the host in the distro, for tests.
    #[cfg(test)]
    Distro(DistroCommand),
}

/// The host the shell started, the streams pages have open on it, and the
/// one HTTP client every call uses.
#[derive(Default)]
pub struct AgentHostState {
    host: Mutex<Option<AgentHost>>,
    /// The messaging host beside the shell, where one runs
    /// (`agent_host_messaging.rs`). Locked after `host`, never before it.
    messaging_host: Mutex<Option<AgentHost>>,
    /// Makes the command that starts a stand-in messaging host, for tests.
    #[cfg(test)]
    messaging_launch: Option<HostCommand>,
    /// The streams pages have open on the host, with no limit per page.
    streams: PageStreams,
    client: Mutex<Option<reqwest::Client>>,
    /// The distro's start checks as read after the host there started, or
    /// none for a host beside the shell.
    start_checks: StartChecks,
    /// The sandbox parts downloading now, for the runtime's update
    /// (`agent_host_runtime.rs`) and the WSL setup alike ([`part_locks`]).
    part_locks: PartLocks,
    /// How the runtime's last update ended, for the page.
    runtime_update: RuntimeUpdateKept,
    /// How far Studio's start has got, for `start_status`.
    progress: StartProgress,
    /// The Windows folders mounted in the distro and named to the host
    /// (`agent_host_workspace_location.rs`).
    workspace_mounts: WorkspaceMounts,
    launch: Launch,
}

impl AgentHostState {
    /// A state whose host is started with `command`, for tests.
    #[cfg(test)]
    pub fn with_command(command: impl Fn() -> Command + Send + Sync + 'static) -> Self {
        Self {
            launch: Launch::Local(Box::new(command)),
            ..Self::default()
        }
    }

    /// A state whose host is started in the distro, relayed, with
    /// `command`, for tests.
    #[cfg(test)]
    pub fn with_distro_command(command: impl Fn(u16) -> Command + Send + Sync + 'static) -> Self {
        Self {
            launch: Launch::Distro(Box::new(command)),
            ..Self::default()
        }
    }

    /// A state whose host is started with `harness`, and whose messaging
    /// host beside it with `messaging`, as on Windows with the distro, for
    /// tests.
    #[cfg(test)]
    pub fn with_messaging_command(
        harness: impl Fn() -> Command + Send + Sync + 'static,
        messaging: impl Fn() -> Command + Send + Sync + 'static,
    ) -> Self {
        Self {
            launch: Launch::Local(Box::new(harness)),
            messaging_launch: Some(Box::new(messaging)),
            ..Self::default()
        }
    }

    /// The client every call to the host uses: loopback only, so no proxy,
    /// no redirects, and a time limit on connecting.
    fn client(&self) -> Result<reqwest::Client, HostRefusal> {
        let mut client = self.client.lock().map_err(|_| poisoned())?;
        if let Some(client) = client.as_ref() {
            return Ok(client.clone());
        }
        let built = reqwest::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(CONNECT_TIMEOUT)
            .build()
            .map_err(unavailable)?;
        *client = Some(built.clone());
        Ok(built)
    }
}

/// The sandbox parts downloading now, shared by the WSL setup and the
/// runtime's update, so one part never downloads twice at once, such as
/// when Retry runs while a setup downloads (HAL-20594).
// Only Windows runs the WSL setup.
#[cfg_attr(not(windows), allow(dead_code))]
#[must_use]
pub fn part_locks<R: Runtime>(app: &AppHandle<R>) -> &PartLocks {
    &app.state::<AgentHostState>().inner().part_locks
}

/// The host's answer to a JSON route: its status and body (`null` when the
/// body is empty; a body that isn't JSON is refused, see `read_answer`).
#[derive(Debug, Serialize)]
pub struct HostAnswer {
    status: u16,
    body: Value,
}

/// What `agent_host_stream` answers: the page's id for the stream, whose
/// lines then come on the channel, or the host's answer when it refused it.
#[derive(Debug, Serialize)]
#[serde(untagged)]
pub enum StreamStart {
    Opened { stream: u64 },
    Refused { answer: HostAnswer },
}

/// One message on a stream's channel: a line, parsed from JSON, then
/// `end`, or `failed` when the stream broke off.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum StreamMessage {
    Line { line: Value },
    End,
    Failed { message: String },
}

/// Calls a JSON route of the host with `body` (`{}` for a POST when there
/// is none, or it is `null`; a GET takes none). Quick ask's box may call
/// only the routes its page calls (`window_routes`).
#[tauri::command]
pub async fn agent_host_request<R: Runtime>(
    webview: Webview<R>,
    route: String,
    body: Option<Value>,
) -> Result<HostAnswer, HostRefusal> {
    let app = webview.app_handle().clone();
    window_may_call(webview.label(), &route)?;
    let route = named_route(&route, Answer::Json)?;
    unfenced_allow::ask_before_allow(&app, route).await?;
    remote_asks::ask_before_remote_save(&app, route, body.as_ref()).await?;
    risky_answer::send_for_the_page(&app, route, body).await
}

/// Calls a stream route of the host, as the page's stream `stream`. Its
/// lines go to `channel` until the host ends the stream, the page ends it
/// with `agent_host_stream_end`, or the page reloads or closes.
#[tauri::command]
pub async fn agent_host_stream<R: Runtime>(
    webview: Webview<R>,
    route: String,
    stream: u64,
    body: Option<Value>,
    channel: Channel<StreamMessage>,
) -> Result<StreamStart, HostRefusal> {
    let route = named_route(&route, Answer::Stream)?;
    let app = webview.app_handle().clone();
    let key = StreamKey {
        page: webview.label().to_owned(),
        stream,
    };
    let serial = app
        .state::<AgentHostState>()
        .streams
        .open(&key)
        .map_err(|refusal| open_refusal(refusal, &key))?;
    let response = match send(&app, route, body).await {
        Ok(response) => response,
        Err(refusal) => {
            app.state::<AgentHostState>().streams.forget(&key, serial);
            return Err(refusal);
        }
    };
    if response.status() != reqwest::StatusCode::OK {
        app.state::<AgentHostState>().streams.forget(&key, serial);
        let answer = read_answer(response).await?;
        return Ok(StreamStart::Refused { answer });
    }
    let task_app = app.clone();
    let task_key = key.clone();
    // The page may have ended the stream, or reloaded, while the host
    // answered. Then no task starts, and dropping the response hangs up.
    let started = app
        .state::<AgentHostState>()
        .streams
        .start(&key, serial, move || {
            tauri::async_runtime::spawn(forward_lines(
                task_app, task_key, serial, response, channel,
            ))
        });
    if !started {
        return Err(HostRefusal::new(
            "stream_ended",
            "the page ended the stream before the agent host opened it",
        ));
    }
    Ok(StreamStart::Opened { stream })
}

/// Ends a stream the page no longer reads. Hanging up tells the host the
/// caller has gone. An id that has already ended is fine.
#[tauri::command]
pub fn agent_host_stream_end<R: Runtime>(webview: Webview<R>, stream: u64) {
    let page = webview.label();
    webview
        .state::<AgentHostState>()
        .streams
        .end(|key| key.page == page && key.stream == stream);
}

fn open_refusal(refusal: OpenRefusal, key: &StreamKey) -> HostRefusal {
    match refusal {
        OpenRefusal::InUse => HostRefusal::new(
            "stream_in_use",
            format!("the page already has a stream {}", key.stream),
        ),
        // The agent host's list has no limit per page, so this doesn't come.
        OpenRefusal::TooMany => HostRefusal::new(
            "too_many_streams",
            "the page has as many agent host streams open as it may",
        ),
        OpenRefusal::Poisoned => poisoned(),
    }
}

fn named_route(name: &str, answer: Answer) -> Result<Route, HostRefusal> {
    find_route(name, answer).ok_or_else(|| {
        HostRefusal::new(
            "unknown_route",
            format!("{name:?} isn't a route of the agent host"),
        )
    })
}

/// Sends one request to the host that serves the route, with its launch
/// token and no `Origin`. A JSON route has [`REQUEST_TIMEOUT`] for its whole
/// answer.
async fn send<R: Runtime>(
    app: &AppHandle<R>,
    route: Route,
    body: Option<Value>,
) -> Result<reqwest::Response, HostRefusal> {
    let handshake = messaging::host_serving(app, route.path).await?;
    send_to(app, &handshake, route, body).await
}

/// Sends one request to the host `handshake` names, as [`send`] does.
async fn send_to<R: Runtime>(
    app: &AppHandle<R>,
    handshake: &Handshake,
    route: Route,
    body: Option<Value>,
) -> Result<reqwest::Response, HostRefusal> {
    let body = request_body(route, body)?;
    let client = app.state::<AgentHostState>().client()?;
    let url = format!("{}{}", handshake.url(), route.path);
    let mut request = match body {
        None => client.get(url),
        Some(bytes) => client
            .post(url)
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .body(bytes),
    };
    if route.answer == Answer::Json {
        request = request.timeout(REQUEST_TIMEOUT);
    }
    request
        .bearer_auth(handshake.token())
        .send()
        .await
        .map_err(|error| {
            if error.is_timeout() {
                unavailable("the agent host didn't answer in time")
            } else {
                unavailable("the agent host didn't answer")
            }
        })
}

/// The bytes a route sends: none for a GET, and the body as JSON for a
/// POST, `{}` when there is none or it is `null`. A GET given a body is
/// refused rather than sent without it.
fn request_body(route: Route, body: Option<Value>) -> Result<Option<Vec<u8>>, HostRefusal> {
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
async fn read_answer(mut response: reqwest::Response) -> Result<HostAnswer, HostRefusal> {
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

/// Passes the stream's lines to the page, then how it ended, and forgets
/// the stream. Dropping the response hangs up on the host.
async fn forward_lines<R: Runtime>(
    app: AppHandle<R>,
    key: StreamKey,
    serial: u64,
    mut response: reqwest::Response,
    channel: Channel<StreamMessage>,
) {
    let ending = stream_lines::read_lines(&mut response, &channel).await;
    drop(response);
    // The page may have gone; then nobody hears how it ended.
    let _ = channel.send(ending);
    app.state::<AgentHostState>().streams.forget(&key, serial);
}

#[cfg(test)]
#[path = "agent_host_tests.rs"]
mod tests;
