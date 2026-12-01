//! Requirement `risky-answer-confirm`: through `agent_host_request`, an
//! answer that approves a risky item waits on the agent host's approval
//! desk, and the shell answers the desk's approval with the person's yes or
//! no from its own dialog, signed with its confirmer key; the page can name
//! neither approval route. Against the stand-in host of `agent_host_tests.rs`,
//! whose small desk holds the item `risky`'s answer as either engine's host
//! does: the shell can't tell them apart, and needn't.

use std::net::TcpStream;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Sender, TryRecvError, channel};
use std::sync::{Arc, Mutex};

use halonic_agent_host::{Answer, find_route};
use halonic_approval_confirmer::{Answer as Said, KeyStore};
use halonic_secrets::SecretError;
use serde_json::{Value, json};

use tauri::Manager;

use super::super::risky_answer::{TestAsk, send_answer};
use super::{
    ANSWERED, AfterHandshake, FakeHost, HostAnswer, HostRefusal, Seen, Shell, WAIT, as_json,
    request, respond,
};
use crate::agent_host_confirmer::{ConfirmerState, LOCAL_HOST_ID};

/// The digest the stand-in desk gives the item `risky`'s approval.
const DIGEST: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

/// The stand-in desk's approval for the item `risky`, with the host's question.
const APPROVAL: &str = r#"{"id":"approval-1","kind":"risky-answer","question":"Ada asks: Hire an agent\n- ACME_DEPLOY_TOKEN (gets a secret)","digest":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef","expiresAt":"2026-11-30T12:00:00.000Z"}"#;

/// The stand-in host's approval desk: an answer for the item `risky` waits
/// on one approval until the shell answers it, and goes only on a yes. The
/// item `late`'s approval ends as soon as the shell has read it, as at the
/// desk's deadline. The item `other-key`'s approval takes only a no, as a
/// desk that keeps another computer's key does.
#[derive(Default)]
pub(super) struct FakeDesk {
    waiting: Mutex<Option<Sender<String>>>,
    ends_once_read: AtomicBool,
    keeps_another_key: AtomicBool,
}

impl FakeDesk {
    /// Answers the desk's routes and the items `risky`'s and `late`'s
    /// answers; `false` for any other request.
    pub(super) fn serve(&self, path: &str, body: &[u8], connection: &mut TcpStream) -> bool {
        let text = String::from_utf8_lossy(body);
        let late = text.contains(r#""item":"late""#);
        let other_key = text.contains(r#""item":"other-key""#);
        match path {
            "/v1/messaging/answer" if late || other_key || text.contains(r#""item":"risky""#) => {
                let (answered, said) = channel();
                self.ends_once_read.store(late, Ordering::SeqCst);
                self.keeps_another_key.store(other_key, Ordering::SeqCst);
                *self.waiting.lock().expect("the desk") = Some(answered);
                match said.recv_timeout(WAIT).as_deref() {
                    Ok("yes") => respond(connection, 200, ANSWERED),
                    _ => respond(
                        connection,
                        409,
                        r#"{"error":{"kind":"not_approved"},"outcome":"declined"}"#,
                    ),
                }
            }
            "/v1/approvals/list" => {
                let mut waiting = self.waiting.lock().expect("the desk");
                let open = waiting.is_some();
                if self.ends_once_read.load(Ordering::SeqCst) {
                    // Dropping the sender ends the held answer as declined.
                    waiting.take();
                }
                drop(waiting);
                let approvals = if open { APPROVAL } else { "" };
                respond(
                    connection,
                    200,
                    &format!(r#"{{"approvals":[{approvals}]}}"#),
                );
            }
            "/v1/approvals/answer" => {
                let command: Value = serde_json::from_slice(body).unwrap_or_default();
                let mut answer = command["answer"].as_str().unwrap_or_default().to_owned();
                if self.keeps_another_key.load(Ordering::SeqCst) {
                    answer = "no".to_owned();
                }
                let status = if answer == "yes" {
                    "approved"
                } else {
                    "declined"
                };
                if let Some(waiting) = self.waiting.lock().expect("the desk").take() {
                    let _ = waiting.send(answer);
                }
                respond(connection, 200, &format!(r#"{{"status":"{status}"}}"#));
            }
            _ => return false,
        }
        true
    }
}

/// A keychain in memory, or one that can't be reached.
#[derive(Default)]
struct MemoryKeys {
    kept: Mutex<Option<String>>,
    unreachable: bool,
}

impl KeyStore for MemoryKeys {
    fn read(&self) -> Result<Option<String>, SecretError> {
        if self.unreachable {
            return Err(SecretError::Unavailable);
        }
        Ok(self.kept.lock().expect("the keys").clone())
    }

    fn write(&self, key: &str) -> Result<(), SecretError> {
        *self.kept.lock().expect("the keys") = Some(key.to_owned());
        Ok(())
    }
}

/// A shell whose confirmer key is kept in `keys`.
fn shell_with(fake: &FakeHost, keys: MemoryKeys) -> Shell {
    let shell = Shell::new(fake, AfterHandshake::WaitForInput);
    shell
        .handle()
        .manage(ConfirmerState::with_store(Arc::new(keys)));
    shell
}

/// The page's approve of `item`.
fn approve(item: &str) -> Value {
    json!({
        "workspace": "/work/acme",
        "item": item,
        "answer": { "kind": "option", "option": "approve" },
    })
}

/// Sends the page's `body` as an inbox answer, answering the shell's
/// question `yes`, and gives the answer and the question it asked.
fn answer_with(
    shell: &Shell,
    body: Value,
    yes: bool,
) -> (Result<HostAnswer, HostRefusal>, Option<String>) {
    let route = find_route("POST /v1/messaging/answer", Answer::Json).expect("the page's route");
    let asked = Arc::new(Mutex::new(None));
    let recorded = Arc::clone(&asked);
    let answer = tauri::async_runtime::block_on(send_answer(
        &shell.handle(),
        route,
        Some(body),
        move |question| {
            *recorded.lock().expect("the question") = Some(question);
            yes
        },
    ));
    let question = asked.lock().expect("the question").take();
    (answer, question)
}

/// The next request the fake host saw, past the shell's reads of the list.
fn next_request(fake: &FakeHost) -> (String, Value) {
    loop {
        match fake.next() {
            Seen::Request { route, .. } if route == "POST /v1/approvals/list" => {}
            Seen::Request { route, body, .. } => {
                return (route, serde_json::from_str(&body).expect("JSON"));
            }
            Seen::HungUp(path) => panic!("a request, not a hang-up on {path}"),
        }
    }
}

/// Whether the fake host saw nothing more than reads of the list.
fn saw_nothing_more(fake: &FakeHost) -> bool {
    loop {
        match fake.seen.try_recv() {
            Ok(Seen::Request { route, .. }) if route == "POST /v1/approvals/list" => {}
            Err(TryRecvError::Empty) => return true,
            _ => return false,
        }
    }
}

/// The shell's signed answer the desk got, as its signature should read.
fn signed(shell: &Shell, said: Said) -> Value {
    let app = shell.handle();
    let confirmer = app.state::<ConfirmerState>().confirmer().expect("a key");
    let signature = confirmer
        .sign(LOCAL_HOST_ID, "approval-1", DIGEST, said)
        .expect("signed");
    json!({
        "id": "approval-1",
        "digest": DIGEST,
        "answer": said.as_str(),
        "host": LOCAL_HOST_ID,
        "signature": signature,
    })
}

#[test]
fn a_risky_approve_the_person_declines_ends_with_a_signed_no() {
    let fake = FakeHost::serve();
    let shell = shell_with(&fake, MemoryKeys::default());

    let (answer, question) = answer_with(&shell, approve("risky"), false);

    let refusal = answer.expect_err("declined");
    assert_eq!(refusal.kind, "declined");
    let question = question.expect("the shell asked");
    assert!(
        question.starts_with("Ada asks: Hire an agent\n"),
        "{question}"
    );
    assert!(
        question.contains("- ACME_DEPLOY_TOKEN (gets a secret)"),
        "{question}"
    );
    assert_eq!(
        next_request(&fake),
        ("POST /v1/messaging/answer".to_owned(), approve("risky"))
    );
    assert_eq!(
        next_request(&fake),
        (
            "POST /v1/approvals/answer".to_owned(),
            signed(&shell, Said::No)
        )
    );
    assert!(saw_nothing_more(&fake), "nothing more reached the host");
}

#[test]
fn a_risky_approve_after_the_persons_yes_goes_with_a_signed_yes() {
    let fake = FakeHost::serve();
    let shell = shell_with(&fake, MemoryKeys::default());

    let (answer, question) = answer_with(&shell, approve("risky"), true);

    let answer = answer.expect("sent");
    assert_eq!(answer.status, 200);
    assert_eq!(answer.body["result"]["outcome"], "answered");
    assert!(question.is_some(), "the shell asked");
    let _ = next_request(&fake);
    assert_eq!(
        next_request(&fake),
        (
            "POST /v1/approvals/answer".to_owned(),
            signed(&shell, Said::Yes)
        )
    );
}

#[test]
fn a_yes_after_the_approval_ended_sends_nothing() {
    let fake = FakeHost::serve();
    let shell = shell_with(&fake, MemoryKeys::default());
    let route = find_route("POST /v1/messaging/answer", Answer::Json).expect("the page's route");
    let (click, clicked) = channel::<()>();
    let clicked = Mutex::new(clicked);

    // The dialog stays open until the page's answer has come back.
    let answer = tauri::async_runtime::block_on(send_answer(
        &shell.handle(),
        route,
        Some(approve("late")),
        move |_| {
            let _ = clicked.lock().expect("the click").recv();
            true
        },
    ));
    click.send(()).expect("the dialog is still open");

    let answer = answer.expect("the host's answer");
    assert_eq!(answer.status, 409);
    assert_eq!(answer.body["error"]["kind"], "not_approved");
    assert_eq!(
        next_request(&fake),
        ("POST /v1/messaging/answer".to_owned(), approve("late"))
    );
    assert!(saw_nothing_more(&fake), "no answer reached the desk");
    let app = shell.handle();
    assert!(
        app.state::<ConfirmerState>().claim("approval-1"),
        "the ended approval was forgotten"
    );
}

#[test]
fn without_a_key_even_a_yes_is_sent_as_an_unsigned_no() {
    let fake = FakeHost::serve();
    let keys = MemoryKeys {
        unreachable: true,
        ..MemoryKeys::default()
    };
    let shell = shell_with(&fake, keys);

    let (answer, _) = answer_with(&shell, approve("risky"), true);

    // Sending the same yes again ends the same way, so the page is told why.
    let refusal = serde_json::to_value(answer.expect_err("unconfirmed")).expect("JSON");
    assert_eq!(refusal["kind"], "unconfirmed");
    assert_eq!(refusal["reason"], "no-key");
    let _ = next_request(&fake);
    let (route, sent) = next_request(&fake);
    assert_eq!(route, "POST /v1/approvals/answer");
    assert_eq!(sent["answer"], "no");
    assert_eq!(sent["signature"], "");
}

#[test]
fn a_signed_yes_the_host_declines_is_refused_as_another_key() {
    let fake = FakeHost::serve();
    let shell = shell_with(&fake, MemoryKeys::default());

    let (answer, _) = answer_with(&shell, approve("other-key"), true);

    let refusal = serde_json::to_value(answer.expect_err("unconfirmed")).expect("JSON");
    assert_eq!(refusal["kind"], "unconfirmed");
    assert_eq!(refusal["reason"], "other-key");
    let _ = next_request(&fake);
    let (_, sent) = next_request(&fake);
    assert_eq!(sent, signed(&shell, Said::Yes));
}

#[test]
fn any_other_answer_goes_through_without_asking() {
    let fake = FakeHost::serve();
    let shell = shell_with(&fake, MemoryKeys::default());

    let answer = request(
        &shell.handle(),
        "POST /v1/messaging/answer",
        Some(approve("normal")),
    )
    .expect("sent");

    assert_eq!(answer.status, 200);
    assert_eq!(
        next_request(&fake),
        ("POST /v1/messaging/answer".to_owned(), approve("normal"))
    );
    assert!(saw_nothing_more(&fake));
}

#[test]
fn the_page_cant_name_the_approval_routes() {
    let fake = FakeHost::serve();
    let shell = shell_with(&fake, MemoryKeys::default());

    for route in [
        "POST /v1/approvals/list",
        "POST /v1/approvals/answer",
        "POST /v1/messaging/answer-confirmed",
    ] {
        let refusal = request(&shell.handle(), route, Some(json!({})))
            .expect_err("only the shell answers approvals");
        assert!(
            as_json(&refusal).contains(r#""kind":"unknown_route""#),
            "{route}"
        );
    }
    // Refused before anything reached a host: none was even started.
    assert_eq!(shell.starts(), 0);
}

#[test]
fn the_page_command_asks_the_shell_before_a_risky_approve() {
    let fake = FakeHost::serve();
    let shell = shell_with(&fake, MemoryKeys::default());
    let asked = Arc::new(Mutex::new(None));
    let recorded = Arc::clone(&asked);
    shell.handle().manage(TestAsk(Arc::new(move |question| {
        *recorded.lock().expect("the question") = Some(question);
        false
    })));

    let refusal = request(
        &shell.handle(),
        "POST /v1/messaging/answer",
        Some(approve("risky")),
    )
    .expect_err("declined");

    assert_eq!(refusal.kind, "declined");
    let question = asked.lock().expect("the question").take();
    assert!(
        question.is_some_and(|question| question.starts_with("Ada asks: Hire an agent\n")),
        "the shell asked with the host's question"
    );
    assert_eq!(
        next_request(&fake),
        ("POST /v1/messaging/answer".to_owned(), approve("risky"))
    );
    assert_eq!(
        next_request(&fake),
        (
            "POST /v1/approvals/answer".to_owned(),
            signed(&shell, Said::No)
        )
    );
    assert!(saw_nothing_more(&fake), "nothing more reached the host");
}
