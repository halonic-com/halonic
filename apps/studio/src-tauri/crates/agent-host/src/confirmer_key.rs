//! Telling the host the desktop's confirmer key (HAL-21572, requirement
//! `agent-host.approval-desk-gate`): the public key the approval desk checks
//! the shell's signed answers against. The shell sends it on every start, on
//! its own connection id 0, the one channel no page reaches:
//!
//! ```text
//! {"op":"confirmer_key","publicKey":"…"}
//! ```
//!
//! and the host answers on id 0 too:
//!
//! ```text
//! {"op":"confirmer_key","result":"registered" | "taken" | "refused"}
//! ```
//!
//! The host keeps the first key it is sent, so `taken` is fine when it keeps
//! this shell's key and a problem otherwise; the caller can't tell the two
//! apart here and says so in its log. The answer never reaches the
//! keychain: both readers of id 0 (`loopback_secrets.rs` and the relay's
//! `secrets.rs`) take it out first.

use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::{Duration, Instant};

use serde::Deserialize;

use crate::AgentHost;

/// How long the shell waits for the host to answer the notice. The host
/// writes one small file; this only keeps a hung host from holding the start.
const ANSWER_WAIT: Duration = Duration::from_secs(5);

/// What the host did with the confirmer key.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ConfirmerKeyResult {
    /// The host had no key and keeps this one.
    Registered,
    /// The host already keeps a key: this one, or another.
    Taken,
    /// The host refused the key, or couldn't keep it.
    Refused,
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "snake_case", deny_unknown_fields)]
enum FromHost {
    ConfirmerKey { result: ConfirmerKeyResult },
}

/// The result a `{"op":"confirmer_key","result":…}` answer from the host
/// holds; `None` for anything else, such as a secret request, which never
/// has that `op`.
pub(crate) fn confirmer_key_result(bytes: &[u8]) -> Option<ConfirmerKeyResult> {
    let FromHost::ConfirmerKey { result } = serde_json::from_slice(bytes).ok()?;
    Some(result)
}

/// Waits until `deadline` for the host's answer on `answers`. `None` when
/// the deadline passed or the channel stopped first.
pub(crate) fn wait_answer(
    answers: &Receiver<ConfirmerKeyResult>,
    deadline: Instant,
) -> Option<ConfirmerKeyResult> {
    let left = deadline.saturating_duration_since(Instant::now());
    match answers.recv_timeout(left) {
        Ok(result) => Some(result),
        Err(RecvTimeoutError::Timeout | RecvTimeoutError::Disconnected) => None,
    }
}

impl AgentHost {
    /// Sends `notice`, the confirmer key notice the shell's
    /// `halonic-approval-confirmer` writes, and waits up to five seconds for
    /// the host's answer. `None` when the host has no channel for it (the
    /// shell doesn't answer its secrets), the channel stopped, or the host
    /// didn't answer in time.
    pub fn register_confirmer_key(&self, notice: &[u8]) -> Option<ConfirmerKeyResult> {
        let deadline = Instant::now() + ANSWER_WAIT;
        if let Some(secrets) = self.secrets.as_ref() {
            return secrets.register_confirmer_key(notice.to_vec(), deadline);
        }
        self.relay
            .as_ref()?
            .register_confirmer_key(notice, deadline)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn confirmer_key_answers_are_read_and_nothing_else() {
        assert_eq!(
            confirmer_key_result(br#"{"op":"confirmer_key","result":"taken"}"#),
            Some(ConfirmerKeyResult::Taken)
        );
        assert_eq!(
            confirmer_key_result(br#"{"op":"confirmer_key","result":"registered"}"#),
            Some(ConfirmerKeyResult::Registered)
        );
        for other in [
            br#"{"op":"confirmer_key","result":"maybe"}"#.as_slice(),
            br#"{"op":"confirmer_key","result":"taken","extra":1}"#,
            br#"{"op":"noticed","folder":"acme"}"#,
            br#"{"op":"get","name":"remote_host_key"}"#,
            b"not json",
        ] {
            assert_eq!(confirmer_key_result(other), None);
        }
    }
}
