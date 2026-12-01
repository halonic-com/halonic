//! A risky approve waits for the person's yes in the shell's own dialog (6.8,
//! condition 2, HAL-20441; requirement `risky-answer-confirm`), given on the
//! agent host's approval desk (HAL-21572). The page sends every inbox answer
//! through `agent_host_request`, and a compromised page could approve a hire
//! or a secret without the person's click. So the host holds a risky answer
//! until its desk ends the approval it opened for it, and takes only a yes
//! signed with the shell's confirmer key, which no page holds. While the
//! page's answer waits, the shell reads the host's open approvals, asks in a
//! native dialog the page can't draw or answer, with the host's question,
//! and sends its signed yes or no. What is risky, and what the question
//! says, the host decides. Every other call goes on to `paperclip_key`.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, TryRecvError};
use std::time::Duration;

use halonic_agent_host::{ANSWER_PATH, APPROVALS_ANSWER, APPROVALS_LIST, Handshake, Route};
use halonic_approval_confirmer::{Answer, LOST_KEY_FIX};
use serde::Deserialize;
use serde_json::{Value, json};
use tauri::{AppHandle, Manager, Runtime};

use super::{HostAnswer, HostRefusal, messaging, paperclip_key, read_answer, send_to};
use crate::agent_host_confirmer::{ConfirmerState, LOCAL_HOST_ID};
use crate::native_dialogs::ask_to_approve_risky;

/// How often the shell reads the open approvals while a page's answer waits.
const LIST_EVERY: Duration = Duration::from_millis(500);

/// The kind of approval the host opens for a risky inbox answer.
const RISKY_ANSWER: &str = "risky-answer";

/// Why the shell couldn't confirm the person's yes, as the page's
/// `unconfirmed` refusal names it: the shell has no key, or the host keeps
/// another one.
const NO_KEY: &str = "no-key";
const OTHER_KEY: &str = "other-key";

/// In tests only, app state that answers the shell's question in place of
/// the native dialog, so a test goes through `agent_host_request` itself.
#[cfg(test)]
pub(super) struct TestAsk(pub(super) Arc<dyn Fn(String) -> bool + Send + Sync>);

/// An approval the host's desk waits on, as `POST /v1/approvals/list`
/// answers it.
#[derive(Debug, Deserialize)]
struct OpenApproval {
    id: String,
    kind: String,
    question: String,
    digest: String,
}

/// The answer of `POST /v1/approvals/list`.
#[derive(Debug, Deserialize)]
struct Listed {
    approvals: Vec<OpenApproval>,
}

/// Sends the page's call to `route` with `body`: an inbox answer through
/// [`send_answer`], with the shell's own dialog, any other call through
/// `paperclip_key`.
pub(super) async fn send_for_the_page<R: Runtime>(
    app: &AppHandle<R>,
    route: Route,
    body: Option<Value>,
) -> Result<HostAnswer, HostRefusal> {
    if route.path != ANSWER_PATH {
        return paperclip_key::send_for_the_page(app, route, body).await;
    }
    #[cfg(test)]
    {
        let test_ask = app
            .try_state::<TestAsk>()
            .map(|test_ask| Arc::clone(&test_ask.0));
        if let Some(ask) = test_ask {
            return send_answer(app, route, body, move |question| ask(question)).await;
        }
    }
    let asking = app.clone();
    send_answer(app, route, body, move |question| {
        ask_to_approve_risky(&asking, &question)
    })
    .await
}

/// Sends the page's answer and, while the host holds it, answers each
/// risky-answer approval its desk opens: `ask` shows the question on a
/// worker thread, so the page's other calls keep going while the dialog is
/// open. When the person said no and the host sent nothing, the page gets
/// the refusal `declined`; when they said yes but the shell couldn't confirm
/// it, the refusal `unconfirmed` with why (HAL-22589), since sending it again
/// ends the same way; otherwise it gets the host's answer as it is.
pub(super) async fn send_answer<R: Runtime>(
    app: &AppHandle<R>,
    route: Route,
    body: Option<Value>,
    ask: impl Fn(String) -> bool + Send + Sync + 'static,
) -> Result<HostAnswer, HostRefusal> {
    let handshake = messaging::host_serving(app, route.path).await?;
    let answered = Arc::new(AtomicBool::new(false));
    let sending = {
        let (app, handshake, answered) = (app.clone(), handshake.clone(), Arc::clone(&answered));
        tauri::async_runtime::spawn(async move {
            let answer = match send_to(&app, &handshake, route, body).await {
                Ok(response) => read_answer(response).await,
                Err(refusal) => Err(refusal),
            };
            answered.store(true, Ordering::SeqCst);
            answer
        })
    };
    let ask = Arc::new(ask);
    // The list doesn't say which page call an approval was opened for, so
    // with two risky answers waiting together this call may answer the
    // other's approval, and a no then turns this call's refusal into
    // `declined` where the host said `not_approved`, or the reverse. Only
    // the refusal's wording can differ: each answer still goes on the
    // person's own yes.
    let mut said_no = false;
    let mut unconfirmed = None;
    loop {
        // A first wait, so an answer the host sends at once reads no list.
        tokio::time::sleep(LIST_EVERY).await;
        if answered.load(Ordering::SeqCst) {
            break;
        }
        match next_approval(app, &handshake).await {
            Ok(Some(approval)) => {
                let question = approval.question.clone();
                let Some(yes) = ask_on_a_worker(&ask, question, &answered).await? else {
                    // The desk ended the approval while the dialog was open.
                    forget(app, &approval.id);
                    break;
                };
                said_no |= !yes;
                match answer_approval(app, &handshake, &approval, yes).await {
                    Answered::Taken => forget(app, &approval.id),
                    Answered::Unconfirmed(reason) => {
                        unconfirmed = Some(reason);
                        forget(app, &approval.id);
                    }
                    Answered::Lost => {}
                }
            }
            Ok(None) => {}
            Err(refusal) => {
                // The host still ends its approval at the deadline, and the
                // page then gets its answer.
                halonic_shell_log::record(
                    "approvals",
                    format!("The open approvals couldn't be read: {}", refusal.kind),
                );
                break;
            }
        }
    }
    let answer = sending
        .await
        .map_err(|error| HostRefusal::new("io", error))??;
    if said_no && answer.status != 200 {
        return Err(HostRefusal::new(
            "declined",
            "Nothing was sent because the confirmation window was cancelled.",
        ));
    }
    if let Some(reason) = unconfirmed.filter(|_| answer.status != 200) {
        return Err(HostRefusal::new(
            "unconfirmed",
            "Nothing was sent because the approval couldn't be confirmed on this computer.",
        )
        .with_reason(reason));
    }
    Ok(answer)
}

/// The first risky-answer approval the host waits on that the person
/// hasn't been asked about yet.
async fn next_approval<R: Runtime>(
    app: &AppHandle<R>,
    handshake: &Handshake,
) -> Result<Option<OpenApproval>, HostRefusal> {
    let answer =
        read_answer(send_to(app, handshake, APPROVALS_LIST, Some(json!({}))).await?).await?;
    if answer.status != 200 {
        return Err(HostRefusal::new("io", format!("status {}", answer.status)));
    }
    let listed: Listed =
        serde_json::from_value(answer.body).map_err(|error| HostRefusal::new("io", error))?;
    let Some(state) = app.try_state::<ConfirmerState>() else {
        return Err(HostRefusal::new("io", "the shell has no confirmer"));
    };
    Ok(listed
        .approvals
        .into_iter()
        .find(|approval| approval.kind == RISKY_ANSWER && state.claim(&approval.id)))
}

/// Lets the shell ask about the approval `id` again, once it has ended: the
/// list of asked approvals then stays as small as the open ones.
fn forget<R: Runtime>(app: &AppHandle<R>, id: &str) {
    if let Some(state) = app.try_state::<ConfirmerState>() {
        state.forget(id);
    }
}

/// The person's answer to `question`, asked on a worker thread, or `None`
/// when the page's answer came back (`answered`) while the dialog was open:
/// the desk has ended the approval, so a later click sends nothing, and
/// shell.log says so.
async fn ask_on_a_worker(
    ask: &Arc<impl Fn(String) -> bool + Send + Sync + 'static>,
    question: String,
    answered: &AtomicBool,
) -> Result<Option<bool>, HostRefusal> {
    let ask = Arc::clone(ask);
    let (said, heard) = mpsc::channel();
    tauri::async_runtime::spawn_blocking(move || {
        let _ = said.send(ask(question));
    });
    loop {
        tokio::time::sleep(LIST_EVERY).await;
        match heard.try_recv() {
            Ok(yes) => return Ok(Some(yes)),
            Err(TryRecvError::Disconnected) => {
                return Err(HostRefusal::new("io", "the dialog ended without an answer"));
            }
            Err(TryRecvError::Empty) if answered.load(Ordering::SeqCst) => break,
            Err(TryRecvError::Empty) => {}
        }
    }
    tauri::async_runtime::spawn_blocking(move || {
        if heard.recv().is_ok() {
            halonic_shell_log::record(
                "approvals",
                "An approval was answered too late: it had already ended, so nothing was sent.",
            );
        }
    });
    Ok(None)
}

/// What became of the person's answer to an approval.
#[derive(Debug, PartialEq, Eq)]
enum Answered {
    /// The host took it.
    Taken,
    /// The host took it, but as a no where the person said yes, for the
    /// reason named: [`NO_KEY`] or [`OTHER_KEY`].
    Unconfirmed(&'static str),
    /// It didn't reach the host; shell.log says why.
    Lost,
}

/// Sends the person's answer to `approval`, signed with the confirmer key,
/// and says what the host did with it. Without a key it sends an unsigned
/// no, which ends the approval at once as declined rather than at its
/// deadline; shell.log says why. A signed yes the host declines was signed
/// with a key it doesn't keep, so shell.log names the fix.
async fn answer_approval<R: Runtime>(
    app: &AppHandle<R>,
    handshake: &Handshake,
    approval: &OpenApproval,
    yes: bool,
) -> Answered {
    let answer = if yes { Answer::Yes } else { Answer::No };
    let mut no_key = false;
    let signed = match app.state::<ConfirmerState>().confirmer() {
        Ok(confirmer) => confirmer.sign(LOCAL_HOST_ID, &approval.id, &approval.digest, answer),
        Err(error) => {
            halonic_shell_log::record("approvals", format!("An approval was declined: {error}."));
            no_key = true;
            None
        }
    };
    let (answer, signature) = match signed {
        Some(signature) => (answer, signature),
        None => (Answer::No, String::new()),
    };
    let body = json!({
        "id": approval.id,
        "digest": approval.digest,
        "answer": answer.as_str(),
        "host": LOCAL_HOST_ID,
        "signature": signature,
    });
    let sent = match send_to(app, handshake, APPROVALS_ANSWER, Some(body)).await {
        Ok(response) => read_answer(response).await,
        Err(refusal) => Err(refusal),
    };
    let failed = match sent {
        Ok(answer) if answer.status == 200 => return taken_as(yes, no_key, &answer.body),
        Ok(answer) => format!("status {}", answer.status),
        Err(refusal) => refusal.kind.to_owned(),
    };
    halonic_shell_log::record(
        "approvals",
        format!("An approval's answer didn't reach the agent host: {failed}"),
    );
    Answered::Lost
}

/// What the host's `{ status }` for an answer it took means for the
/// person's `yes`.
fn taken_as(yes: bool, no_key: bool, body: &Value) -> Answered {
    if !yes {
        return Answered::Taken;
    }
    if no_key {
        return Answered::Unconfirmed(NO_KEY);
    }
    if body["status"] != "declined" {
        return Answered::Taken;
    }
    halonic_shell_log::record(
        "approvals",
        format!(
            "A signed yes was declined: the agent host keeps another confirmer key. {LOST_KEY_FIX}"
        ),
    );
    Answered::Unconfirmed(OTHER_KEY)
}
