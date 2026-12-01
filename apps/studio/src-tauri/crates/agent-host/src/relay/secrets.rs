//! The host's secret requests on id 0, answered on a thread of their own:
//! a keychain may take a while, or wait for the person to allow access, and
//! the clients' frames must not wait for it. One request may be in flight;
//! the host sends the next only after it read the answer. The host's answers
//! to the shell's notices travel on id 0 too: to the confirmer key notice
//! (`confirmer_key.rs`) and to the folders the shell names or closes
//! (`opened_workspaces.rs`). They go to the shell's waiting call, never to
//! the keychain.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::time::Instant;

use halonic_secrets::SecretBackend;

use super::{Broken, DATA, Relay, Shared, spawn};
use crate::confirmer_key::{ConfirmerKeyResult, confirmer_key_result, wait_answer};
use crate::host_secrets::{HOST_SECRETS_ID, answer};
use crate::opened_workspaces::noticed_folder;

/// Where the host's answers to the shell's notices on id 0 come in.
pub(super) struct ShellAnswers {
    confirmer: Receiver<ConfirmerKeyResult>,
    /// The folders the host answered `noticed` for, in order.
    noticed: Receiver<String>,
}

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
    /// Where the host's `noticed` answers go.
    noticed: Sender<String>,
}

impl SecretRequests {
    /// Passes a frame the host sent on id 0. Only `data` carries a request;
    /// any other kind, or a second request before the first was answered,
    /// breaks the stream. An answer to one of the shell's notices goes to the
    /// shell's waiting call instead, even while a request waits.
    pub(super) fn pass(&self, kind: u8, request: Vec<u8>) -> Result<(), Broken> {
        if kind == DATA
            && let Some(result) = confirmer_key_result(&request)
        {
            // Nobody may wait any more: the shell gave up on it.
            let _ = self.confirmer.send(result);
            return Ok(());
        }
        if kind == DATA
            && let Some(folder) = noticed_folder(&request)
        {
            // As above: a wait that gave up skips it.
            let _ = self.noticed.send(folder);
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
    /// `backend`, and gives where the host's answers to the shell's notices
    /// come in.
    pub(super) fn start_answering_secrets(
        self: &Arc<Self>,
        backend: Arc<dyn SecretBackend>,
    ) -> (SecretRequests, ShellAnswers) {
        let (requests, received) = mpsc::channel();
        let (confirmer, confirmer_answers) = mpsc::channel();
        let (noticed, noticed_answers) = mpsc::channel();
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
            noticed,
        };
        let answers = ShellAnswers {
            confirmer: confirmer_answers,
            noticed: noticed_answers,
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
        let answers = &self.answers.as_ref()?.confirmer;
        while answers.try_recv().is_ok() {}
        if self.is_stopped() || self.shared.send(HOST_SECRETS_ID, DATA, notice).is_err() {
            return None;
        }
        wait_answer(answers, deadline)
    }

    /// Sends the shell's `notice` to the host on id 0, whole, between the
    /// answers to its secret requests. False when the relay doesn't answer
    /// the host's secrets, so the host has no channel for it, or stopped.
    /// Only the shell calls it: a client's bytes always go on the client's
    /// own id.
    pub(crate) fn notify(&self, notice: &[u8]) -> bool {
        self.answers.is_some()
            && !self.is_stopped()
            && self.shared.send(HOST_SECRETS_ID, DATA, notice).is_ok()
    }

    /// Waits until `deadline` for the host's `noticed` answer for `folder`,
    /// skipping answers for folders an earlier wait gave up on. False when
    /// the deadline passed, the relay stopped first, or it has no channel.
    pub(crate) fn wait_noticed(&self, folder: &str, deadline: Instant) -> bool {
        let Some(answers) = self.answers.as_ref() else {
            return false;
        };
        loop {
            let left = deadline.saturating_duration_since(Instant::now());
            match answers.noticed.recv_timeout(left) {
                Ok(noticed) if noticed == folder => return true,
                Ok(_) => {}
                Err(RecvTimeoutError::Timeout | RecvTimeoutError::Disconnected) => return false,
            }
        }
    }
}

#[cfg(test)]
mod tests;
