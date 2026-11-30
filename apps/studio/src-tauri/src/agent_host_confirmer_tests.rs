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
