//! The host's secret requests on id 0, answered on a thread of their own:
//! a keychain may take a while, or wait for the person to allow access, and
//! the clients' frames must not wait for it. One request may be in flight;
//! the host sends the next only after it read the answer. The host's answer
//! to the shell's confirmer key notice travels on id 0 too
//! (`confirmer_key.rs`); it goes to the shell's waiting call, never to the
//! keychain.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver, Sender};
use std::time::Instant;

use halonic_secrets::SecretBackend;

use super::{Broken, DATA, Relay, Shared, spawn};
use crate::confirmer_key::{ConfirmerKeyResult, confirmer_key_result, wait_answer};
use crate::host_secrets::{HOST_SECRETS_ID, answer};

/// Where the thread that reads the host's frames passes its secret requests.
pub(super) struct SecretRequests {
    requests: Sender<Vec<u8>>,
    /// Set when a request arrives, and cleared just before its answer is
    /// queued for the host, so the host may send its next request as soon as
    /// it has read the answer. A refused request leaves it set: the relay
    /// stops instead.
    in_flight: Arc<AtomicBool>,
    /// Where the host's answers to the confirmer key notice go.
    confirmer: Sender<ConfirmerKeyResult>,
}

impl SecretRequests {
    /// Passes a frame the host sent on id 0. Only `data` carries a request;
    /// any other kind, or a second request before the first was answered,
    /// breaks the stream. An answer to the confirmer key notice goes to the
    /// shell's waiting call instead.
    pub(super) fn pass(&self, kind: u8, request: Vec<u8>) -> Result<(), Broken> {
        if kind == DATA
            && let Some(result) = confirmer_key_result(&request)
        {
            // Nobody may wait any more: the shell gave up on it.
            let _ = self.confirmer.send(result);
            return Ok(());
        }
        if kind != DATA || self.in_flight.swap(true, Ordering::SeqCst) {
            return Err(Broken);
        }
        self.requests.send(request).map_err(|_| Broken)
    }
}

impl Shared {
    /// Starts the thread that answers the host's secret requests with
    /// `backend`, and gives the receiver of the host's answers to the
    /// confirmer key notice.
    pub(super) fn start_answering_secrets(
        self: &Arc<Self>,
        backend: Arc<dyn SecretBackend>,
    ) -> (SecretRequests, Receiver<ConfirmerKeyResult>) {
        let (requests, received) = mpsc::channel();
        let (confirmer, answers) = mpsc::channel();
        let in_flight = Arc::new(AtomicBool::new(false));
        let shared = Arc::clone(self);
        let answered = Arc::clone(&in_flight);
        spawn("relay-host-secrets", move || {
            shared.answer_secrets(backend.as_ref(), &received, &answered);
        });
        let requests = SecretRequests {
            requests,
            in_flight,
            confirmer,
        };
        (requests, answers)
    }

    /// Answers each request on id 0. A refused one stops the relay, which
    /// closes the host's input, so the host stops too.
    fn answer_secrets(
        &self,
        backend: &dyn SecretBackend,
        requests: &Receiver<Vec<u8>>,
        in_flight: &AtomicBool,
    ) {
        for request in requests {
            let Ok(answer) = answer(backend, &request) else {
                self.stop();
                return;
            };
            // Cleared first: the host may send its next request as soon as
            // it has this answer.
            in_flight.store(false, Ordering::SeqCst);
            if self.send(HOST_SECRETS_ID, DATA, &answer).is_err() {
                return;
            }
        }
    }
}

impl Relay {
    /// Sends the confirmer key `notice` on id 0 and waits until `deadline`
    /// for the host's answer. `None` when the relay doesn't answer the
    /// host's secrets, so the host has no channel for it, when it stopped,
    /// or when the deadline passed. An answer left from an earlier wait
    /// that gave up is dropped first.
    pub(crate) fn register_confirmer_key(
        &self,
        notice: &[u8],
        deadline: Instant,
    ) -> Option<ConfirmerKeyResult> {
        let answers = self.confirmer.as_ref()?;
        while answers.try_recv().is_ok() {}
        if self.is_stopped() || self.shared.send(HOST_SECRETS_ID, DATA, notice).is_err() {
            return None;
        }
        wait_answer(answers, deadline)
    }
}

#[cfg(test)]
mod tests;
