//! Requirement `studio.src-tauri.paperclip-sign-in-revoke`: a test
//! sign-in's revoke deletes the keychain entry unless the host answers
//! `key-changed`, and holds the connection's turn while it asks.

use halonic_secrets::{MemoryBackend, SecretBackend};

use super::tests::{RefusesWrites, entry_name};
use super::*;

/// A keychain whose `acme` entry holds a made-up key.
fn kept() -> MemoryBackend {
    let keychain = MemoryBackend::default();
    keychain
        .set(&entry_name(), r#"{"key":"pk-made-up"}"#)
        .expect("the keychain writes");
    keychain
}

/// The host's answer's `outcome`, as the shell reads it from a `200` body.
fn outcome(answer: Option<&str>) -> Option<String> {
    answer.map(str::to_owned)
}

fn has_entry(keychain: &dyn SecretBackend) -> bool {
    keychain
        .get(&entry_name())
        .expect("the keychain reads")
        .is_some()
}

#[test]
fn deletes_the_entry_whatever_the_host_answered_but_key_changed() {
    for answer in [
        Some("revoked"),
        Some("not-revoked"),
        Some("something-else"),
        None,
    ] {
        let keychain = kept();

        let result = revoke_sign_in(
            &keychain,
            &KeepTurns::default(),
            "acme",
            || answer,
            |answer| outcome(*answer),
        );

        assert_eq!(result.expect("the delete succeeds"), answer);
        assert!(!has_entry(&keychain), "{answer:?} deletes the entry");
    }
}

#[test]
fn keeps_the_entry_after_key_changed() {
    let keychain = kept();

    let result = revoke_sign_in(
        &keychain,
        &KeepTurns::default(),
        "acme",
        || Some("key-changed"),
        |answer| outcome(*answer),
    );

    assert_eq!(result.expect("nothing is deleted"), Some("key-changed"));
    assert!(has_entry(&keychain), "the later sign-in's entry stays");
}

#[test]
fn says_when_the_keychain_refuses_the_delete() {
    let keychain = RefusesWrites::default();

    let result = revoke_sign_in(
        &keychain,
        &KeepTurns::default(),
        "acme",
        || Some("revoked"),
        |answer| outcome(*answer),
    );

    assert!(result.is_err());
}

#[test]
fn holds_the_connections_turn_while_it_asks_the_host() {
    let keychain = kept();
    let turns = KeepTurns::default();

    let held_while_asking = revoke_sign_in(
        &keychain,
        &turns,
        "acme",
        // A keep of `acme`, in any spelling, would wait here for the turn.
        || turns.of("Acme").try_lock().is_err(),
        |_| Some("revoked".to_owned()),
    );

    assert!(held_while_asking.expect("the delete succeeds"));
    assert!(
        turns.of("acme").try_lock().is_ok(),
        "the turn is free again"
    );
}
