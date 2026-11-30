use std::sync::Mutex;

use ring::signature::{ED25519, UnparsedPublicKey};

use super::*;

/// A store in memory, or one whose keychain can't be reached.
#[derive(Default)]
struct MemoryStore {
    kept: Mutex<Option<String>>,
    unreachable: bool,
}

impl KeyStore for MemoryStore {
    fn read(&self) -> Result<Option<String>, SecretError> {
        if self.unreachable {
            return Err(SecretError::Unavailable);
        }
        Ok(self.kept.lock().expect("store lock").clone())
    }

    fn write(&self, key: &str) -> Result<(), SecretError> {
        *self.kept.lock().expect("store lock") = Some(key.to_owned());
        Ok(())
    }
}

const DIGEST: &str = "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0";

fn verifies(confirmer: &Confirmer, text: &str, signature: &str) -> bool {
    let public_key = base64url::decode(&confirmer.public_key()).expect("public key");
    let signature = base64url::decode(signature).expect("signature");
    UnparsedPublicKey::new(&ED25519, public_key)
        .verify(text.as_bytes(), &signature)
        .is_ok()
}

#[test]
fn approval_confirmer_makes_a_key_once_and_keeps_it() {
    let store = MemoryStore::default();
    let first = Confirmer::load_or_create(&store).expect("made");
    let kept = store.kept.lock().expect("store lock").clone();
    assert!(kept.is_some());
    let second = Confirmer::load_or_create(&store).expect("loaded");
    assert_eq!(first.public_key(), second.public_key());
    assert_eq!(*store.kept.lock().expect("store lock"), kept);
    // A raw Ed25519 public key: 32 bytes.
    assert_eq!(
        base64url::decode(&first.public_key()).map(|key| key.len()),
        Some(32)
    );
}

#[test]
fn approval_confirmer_makes_no_key_without_a_keychain() {
    let store = MemoryStore {
        unreachable: true,
        ..MemoryStore::default()
    };
    let error = Confirmer::load_or_create(&store).expect_err("no keychain");
    assert_eq!(error, ConfirmerError::NoKeychain(SecretError::Unavailable));
    assert!(
        error
            .to_string()
            .starts_with("no keychain, so no confirmer key")
    );
}

#[test]
fn approval_confirmer_leaves_an_entry_that_isnt_a_key() {
    let store = MemoryStore {
        kept: Mutex::new(Some("not-a-key".to_owned())),
        ..MemoryStore::default()
    };
    assert_eq!(
        Confirmer::load_or_create(&store).expect_err("unreadable"),
        ConfirmerError::Unreadable
    );
    assert_eq!(
        store.kept.lock().expect("store lock").as_deref(),
        Some("not-a-key")
    );
}

#[test]
fn approval_confirmer_signs_the_desks_text() {
    let confirmer = Confirmer::load_or_create(&MemoryStore::default()).expect("made");
    let signature = confirmer
        .sign("this-computer", "acme-1", DIGEST, Answer::Yes)
        .expect("signed");
    let text = format!("halonic-approval/v1\nthis-computer\nacme-1\n{DIGEST}\nyes");
    assert!(verifies(&confirmer, &text, &signature));
    // A yes never verifies as a no.
    let no = text.replace("\nyes", "\nno");
    assert!(!verifies(&confirmer, &no, &signature));
}

#[test]
fn approval_confirmer_signs_nothing_outside_the_desks_format() {
    let confirmer = Confirmer::load_or_create(&MemoryStore::default()).expect("made");
    let upper = DIGEST.to_uppercase();
    for (host, id, digest) in [
        ("this-computer", "acme-1\nyes", DIGEST),
        ("this computer", "acme-1", DIGEST),
        ("this-computer", "", DIGEST),
        ("this-computer", "acme-1", upper.as_str()),
        ("this-computer", "acme-1", &DIGEST[1..]),
    ] {
        assert_eq!(confirmer.sign(host, id, digest, Answer::No), None);
    }
    let long_id = "a".repeat(65);
    assert_eq!(
        confirmer.sign("this-computer", &long_id, DIGEST, Answer::No),
        None
    );
}

#[test]
fn approval_confirmer_notice_names_only_the_public_key() {
    let store = MemoryStore::default();
    let confirmer = Confirmer::load_or_create(&store).expect("made");
    let private_key = store
        .kept
        .lock()
        .expect("store lock")
        .clone()
        .expect("kept");
    let notice = String::from_utf8(confirmer.notice()).expect("UTF-8 notice");
    assert_eq!(
        serde_json::from_str::<serde_json::Value>(&notice).expect("JSON notice"),
        json!({ "op": "confirmer_key", "publicKey": confirmer.public_key() })
    );
    assert!(!notice.contains(&private_key));
    assert!(!format!("{confirmer:?}").contains(&private_key));
}
