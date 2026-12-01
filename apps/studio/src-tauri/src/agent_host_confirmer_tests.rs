use std::sync::atomic::{AtomicUsize, Ordering};

use halonic_secrets::SecretError;

use super::*;

/// A keychain in memory that counts its reads, or one that can't be reached.
#[derive(Default)]
struct CountingStore {
    kept: Mutex<Option<String>>,
    reads: AtomicUsize,
    unreachable: bool,
}

impl KeyStore for CountingStore {
    fn read(&self) -> Result<Option<String>, SecretError> {
        self.reads.fetch_add(1, Ordering::SeqCst);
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

#[test]
fn approval_confirmer_key_is_read_once_per_shell() {
    let store = Arc::new(CountingStore::default());
    let state = ConfirmerState::with_store(Arc::clone(&store) as Arc<dyn KeyStore>);

    let first = state.confirmer().expect("made");
    let second = state.confirmer().expect("kept");

    assert_eq!(first.public_key(), second.public_key());
    assert_eq!(store.reads.load(Ordering::SeqCst), 1);
}

#[test]
fn approval_confirmer_without_a_keychain_is_tried_again_next_time() {
    let store = Arc::new(CountingStore {
        unreachable: true,
        ..CountingStore::default()
    });
    let state = ConfirmerState::with_store(Arc::clone(&store) as Arc<dyn KeyStore>);

    assert!(state.confirmer().is_err());
    assert!(state.confirmer().is_err());
    assert_eq!(store.reads.load(Ordering::SeqCst), 2);
}

#[test]
fn approval_confirmer_log_names_the_lost_key_fix_only_when_the_key_is_taken() {
    assert_eq!(
        registration_line(Some(ConfirmerKeyResult::Registered)),
        None
    );
    let taken = registration_line(Some(ConfirmerKeyResult::Taken)).expect("a line");
    assert!(taken.contains("approvals/confirmer-key.json"));
    for other in [Some(ConfirmerKeyResult::Refused), None] {
        let line = registration_line(other).expect("a line");
        assert!(!line.contains("confirmer-key.json"), "{line}");
    }
}

/// An empty profile folder of its own for `name`, removed again by the caller.
fn empty_profile(name: &str) -> PathBuf {
    let root = std::env::temp_dir().join(format!(
        "halonic-approval-key-{name}-{}",
        std::process::id()
    ));
    let _ = std::fs::remove_dir_all(&root);
    std::fs::create_dir_all(&root).expect("profile folder");
    root
}

#[test]
fn approval_key_reveal_shows_the_hosts_key_file() {
    let root = empty_profile("file");
    std::fs::create_dir_all(root.join("approvals")).expect("approvals folder");
    std::fs::write(root.join("approvals/confirmer-key.json"), "{}").expect("key file");

    let shown = key_item_to_reveal(&root);

    std::fs::remove_dir_all(&root).expect("clean up");
    assert_eq!(
        shown,
        Some(root.join("approvals").join("confirmer-key.json"))
    );
}

#[test]
fn approval_key_reveal_shows_the_approvals_folder_when_the_key_file_is_gone() {
    let root = empty_profile("folder");
    std::fs::create_dir_all(root.join("approvals")).expect("approvals folder");

    let shown = key_item_to_reveal(&root);

    std::fs::remove_dir_all(&root).expect("clean up");
    assert_eq!(shown, Some(root.join("approvals")));
}

#[test]
fn approval_key_reveal_has_nothing_to_show_without_an_approvals_folder() {
    let root = empty_profile("none");

    let shown = key_item_to_reveal(&root);

    std::fs::remove_dir_all(&root).expect("clean up");
    assert_eq!(shown, None);
}

#[test]
fn approval_key_reveal_is_granted_to_the_local_windows_only() {
    // The served Studio must never open the file manager on this computer.
    let text = include_str!("../capabilities/desktop-approval-key.json");
    let capability: serde_json::Value = serde_json::from_str(text).expect("the capability is JSON");
    assert_eq!(capability["local"], true);
    assert!(capability.get("remote").is_none(), "{capability}");
    assert_eq!(
        capability["permissions"],
        serde_json::json!(["allow-approval-key-reveal"])
    );
}
