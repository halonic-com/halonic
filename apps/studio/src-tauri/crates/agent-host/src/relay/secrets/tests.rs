//! Id 0 belongs to the host: the relay answers its secret requests there
//! and never gives it to a client, in either direction.

use std::io::Write;
use std::net::Shutdown;
use std::sync::Arc;
use std::time::{Duration, Instant};

use halonic_secrets::{MemoryBackend, SecretBackend, SecretName};
use serde_json::{Value, json};

use super::super::tests::{
    SHORT, StandIn, closed, connect, read_all, relay, serve_stand_in, wait_until,
};
use super::super::{DATA, END, OPEN, RESET, Relay, frame};
use crate::ConfirmerKeyResult;
use crate::held_backend::Held;

const VALUE: &str = "a-test-value-not-a-key";

fn relay_answering(backend: Arc<dyn SecretBackend>) -> (Relay, StandIn) {
    let mut relay = Relay::bind().expect("bind the relay");
    relay.answer_host_secrets(backend);
    serve_stand_in(relay)
}

fn request(host: &mut StandIn, request: &Value) {
    host.send(0, DATA, request.to_string().as_bytes());
}

fn answer(host: &StandIn) -> Value {
    let (id, kind, bytes) = host.next();
    assert_eq!((id, kind), (0, DATA));
    serde_json::from_slice(&bytes).expect("the answer is JSON")
}

#[test]
fn host_secrets_channel_answers_on_id_0_beside_the_clients() {
    let (relay, mut host) = relay_answering(Arc::new(MemoryBackend::new()));
    let mut client = connect(&relay);
    assert_eq!(
        host.next(),
        (1, OPEN, Vec::new()),
        "a client never gets id 0"
    );

    let set = json!({ "op": "set", "name": "remote_host_key", "value": VALUE });
    request(&mut host, &set);
    assert_eq!(answer(&host), json!({ "ok": true, "value": null }));
    request(
        &mut host,
        &json!({ "op": "get", "name": "remote_host_key" }),
    );
    assert_eq!(answer(&host), json!({ "ok": true, "value": VALUE }));

    host.send(1, DATA, b"only the client's");
    host.send(1, END, &[]);
    assert_eq!(read_all(&mut client), b"only the client's");
}

#[test]
fn host_secrets_channel_stops_the_relay_on_a_name_the_host_may_not_reach() {
    let backend = Arc::new(MemoryBackend::new());
    let page_only = SecretName::parse("serve_password").expect("a valid name");
    backend.set(&page_only, VALUE).expect("seed");
    let (relay, mut host) = relay_answering(backend);
    let mut client = connect(&relay);
    assert_eq!(host.next(), (1, OPEN, Vec::new()));

    request(&mut host, &json!({ "op": "get", "name": "serve_password" }));

    assert!(
        host.input_closed(),
        "no answer, and the host's input closes"
    );
    assert!(closed(&mut client));
    assert!(relay.is_stopped());
}

#[test]
fn host_secrets_channel_stops_the_relay_on_anything_but_a_request_on_id_0() {
    for kind in [OPEN, END, RESET] {
        let (relay, mut host) = relay_answering(Arc::new(MemoryBackend::new()));
        host.send(0, kind, &[]);
        assert!(host.input_closed(), "kind {kind}");
        assert!(relay.is_stopped());
    }
    let (relay, mut host) = relay_answering(Arc::new(MemoryBackend::new()));
    host.send(0, DATA, b"not json");
    assert!(host.input_closed());
    assert!(relay.is_stopped());
}

#[test]
fn host_secrets_channel_is_closed_unless_the_shell_answers_secrets() {
    let (relay, mut host) = relay();
    let mut client = connect(&relay);
    assert_eq!(host.next(), (1, OPEN, Vec::new()));

    request(
        &mut host,
        &json!({ "op": "get", "name": "remote_host_key" }),
    );

    assert!(host.input_closed());
    assert!(closed(&mut client));
}

#[test]
fn host_secrets_channel_takes_one_request_at_a_time() {
    let (backend, release) = Held::with_release();
    let (relay, mut host) = relay_answering(backend);
    let get = json!({ "op": "get", "name": "remote_host_key" });
    request(&mut host, &get);
    request(&mut host, &get);

    // The relay stops on the second request while the first still waits
    // for the keychain; letting that one finish then changes nothing.
    wait_until(|| relay.is_stopped());
    release.send(()).expect("release the first request");
    assert!(host.input_closed());
}

#[test]
fn confirmer_key_answer_on_id_0_reaches_the_shell_not_the_keychain() {
    let (relay, mut host) = relay_answering(Arc::new(MemoryBackend::new()));
    let notice = br#"{"op":"confirmer_key","publicKey":"acme"}"#;
    let waiting = std::thread::spawn(move || {
        let deadline = Instant::now() + Duration::from_secs(20);
        let result = relay.register_confirmer_key(notice, deadline);
        (relay, result)
    });

    assert_eq!(host.next(), (0, DATA, notice.to_vec()));
    request(
        &mut host,
        &json!({ "op": "confirmer_key", "result": "taken" }),
    );

    let (relay, result) = waiting.join().expect("the wait ends");
    assert_eq!(result, Some(ConfirmerKeyResult::Taken));
    assert!(!relay.is_stopped());
    request(
        &mut host,
        &json!({ "op": "get", "name": "remote_host_key" }),
    );
    assert_eq!(answer(&host), json!({ "ok": true, "value": null }));
}

#[test]
fn confirmer_key_isnt_sent_unless_the_shell_answers_secrets() {
    let (relay, host) = relay();
    let deadline = Instant::now() + Duration::from_secs(20);

    assert_eq!(relay.register_confirmer_key(b"{}", deadline), None);
    assert!(
        host.frames.recv_timeout(SHORT).is_err(),
        "nothing was written on id 0"
    );
    assert!(!relay.is_stopped());
}

#[test]
fn opened_workspaces_notice_goes_on_id_0_and_its_answer_reaches_the_shell() {
    let (relay, mut host) = relay_answering(Arc::new(MemoryBackend::new()));
    let notice = br#"{"op":"open_workspace","folder":"/mnt/halonic/acme-demo"}"#;
    let waiting = std::thread::spawn(move || {
        let sent = relay.notify(notice);
        let deadline = Instant::now() + Duration::from_secs(20);
        let noticed = relay.wait_noticed("/mnt/halonic/acme-demo", deadline);
        (relay, sent, noticed)
    });

    assert_eq!(host.next(), (0, DATA, notice.to_vec()));
    request(
        &mut host,
        &json!({ "op": "noticed", "folder": "/mnt/halonic/acme-other" }),
    );
    request(
        &mut host,
        &json!({ "op": "noticed", "folder": "/mnt/halonic/acme-demo" }),
    );

    let (relay, sent, noticed) = waiting.join().expect("the wait ends");
    assert!(sent && noticed, "an answer for another folder is skipped");
    assert!(
        !relay.is_stopped(),
        "a noticed answer is never a secret request"
    );
    request(
        &mut host,
        &json!({ "op": "get", "name": "remote_host_key" }),
    );
    assert_eq!(answer(&host), json!({ "ok": true, "value": null }));
}

#[test]
fn opened_workspaces_notice_isnt_sent_unless_the_shell_answers_secrets() {
    let (relay, host) = relay();
    let deadline = Instant::now() + SHORT;

    assert!(!relay.notify(br#"{"op":"open_workspace","folder":"/mnt/halonic/acme"}"#));
    assert!(!relay.wait_noticed("/mnt/halonic/acme", deadline));
    assert!(
        host.frames.recv_timeout(SHORT).is_err(),
        "nothing was written on id 0"
    );
}

#[test]
fn opened_workspaces_wait_gives_up_when_the_host_doesnt_answer() {
    let (relay, host) = relay_answering(Arc::new(MemoryBackend::new()));
    assert!(relay.notify(br#"{"op":"close_workspace","folder":"/mnt/halonic/acme"}"#));
    let started = Instant::now();

    assert!(!relay.wait_noticed("/mnt/halonic/acme", started + SHORT));
    assert!(started.elapsed() >= SHORT);
    assert_eq!(host.next().0, 0);
}

#[test]
fn opened_workspaces_frame_forged_by_a_client_never_reaches_id_0() {
    let (relay, host) = relay_answering(Arc::new(MemoryBackend::new()));
    let mut client = connect(&relay);
    let forged = frame(
        0,
        DATA,
        br#"{"op":"open_workspace","folder":"/mnt/halonic/acme-other"}"#,
    );
    client.write_all(&forged).expect("send");
    client.shutdown(Shutdown::Write).expect("half-close");

    assert_eq!(host.next(), (1, OPEN, Vec::new()));
    let mut passed = Vec::new();
    loop {
        let (id, kind, bytes) = host.next();
        assert_eq!(id, 1, "only the client's own id carries its bytes");
        match kind {
            DATA => passed.extend(bytes),
            END => break,
            other => panic!("a frame of kind {other} before the end"),
        }
    }
    assert_eq!(
        passed, forged,
        "the forged frame is the client's data, as sent"
    );
    assert!(!relay.is_stopped());
}
