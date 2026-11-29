//! Requirement `studio.src-tauri.paperclip-key-keep`: an entry that doesn't
//! name the sign-in's workspace is never written over, and Disconnect leaves
//! one that names only other workspaces (HAL-20471: Liam's option A on
//! HAL-21447, Julian's findings on HAL-20497).

use halonic_secrets::{MemoryBackend, SecretBackend};
use serde_json::json;

use super::tests::{FakeHost, SIGN_IN, WORKSPACE, approved, entry, entry_name};
use super::*;

#[test]
fn an_entry_that_names_only_other_workspaces_is_never_written_over() {
    let others = [
        json!({
            "key": "pk-old",
            "address": "https://paperclip.acme.test",
            "company": "company-acme",
            "workspaces": ["/work/acme-other"],
        }),
        json!({
            "key": "pk-old",
            "address": "https://paperclip.globex.test",
            "company": "company-acme",
            "workspaces": ["/work/acme-other"],
        }),
    ];
    for old in others {
        let keychain = MemoryBackend::new();
        keychain
            .set(&entry_name(), &old.to_string())
            .expect("the old entry");
        let host = FakeHost::answering(vec![]);

        let answer = keep_poll_answer(
            &keychain,
            &host,
            &KeepTurns::default(),
            SIGN_IN,
            approved("pk-new-11"),
        );

        assert_eq!(answer, json!({ "status": "key-not-saved" }));
        assert_eq!(host.calls(), vec!["cancel si-1"]);
        assert_eq!(entry(&keychain), Some(old));
    }
}

#[test]
fn disconnect_in_a_workspace_deletes_only_an_entry_that_names_it_or_cant_be_read() {
    let entries = [
        (json!({ "key": "pk-old", "workspaces": [WORKSPACE] }), false),
        (
            json!({ "key": "pk-old", "workspaces": ["/work/acme-other", WORKSPACE] }),
            false,
        ),
        (
            json!({ "key": "pk-old", "workspaces": ["/work/acme-other"] }),
            true,
        ),
        (
            json!({ "key": "pk-old", "workspaces": ["/work/acme-other", 7] }),
            false,
        ),
        (json!({ "key": "pk-old" }), false),
    ];
    for (old, stays) in entries {
        let keychain = MemoryBackend::new();
        keychain
            .set(&entry_name(), &old.to_string())
            .expect("the old entry");

        forget_paperclip_key_in(&keychain, "acme", WORKSPACE).expect("no keychain error");

        assert_eq!(entry(&keychain).is_some(), stays, "{old}");
    }
    let keychain = MemoryBackend::new();
    forget_paperclip_key_in(&keychain, "acme", WORKSPACE).expect("nothing to delete is fine");
}
