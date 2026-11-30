//! The desktop's approval confirmer key and its registration with the agent
//! host (HAL-21572, plan approved by Liam on HAL-22361). The key is made on
//! the first start that finds none, kept in the OS keychain by
//! `halonic-approval-confirmer`, and its public half is sent to every real
//! host the shell starts, on the host's start-up channel, which no page
//! reaches. The approval desk then takes only answers this shell signed.
//!
//! Nothing here is a decision: where the shell has no key, or the host keeps
//! another, it says so in shell.log, and the host's gates decline what they
//! would have asked.

use std::sync::{Arc, Mutex};

use halonic_agent_host::{AgentHost, ConfirmerKeyResult};
use halonic_approval_confirmer::{Confirmer, ConfirmerError, KeyStore, LOST_KEY_FIX};
use halonic_keychain::DesktopKeychain;
use tauri::{AppHandle, Manager, Runtime};

/// The shell's confirmer key, read or made once it is first needed.
pub(crate) struct ConfirmerState {
    store: Arc<dyn KeyStore>,
    /// The key once it was read or made. A failure isn't kept, so a
    /// keychain unlocked later is found on the next start of a host.
    confirmer: Mutex<Option<Arc<Confirmer>>>,
}

impl Default for ConfirmerState {
    fn default() -> Self {
        Self::with_store(Arc::new(DesktopKeychain::new()))
    }
}

impl ConfirmerState {
    /// The state over `store`; tests pass one in memory.
    pub(crate) fn with_store(store: Arc<dyn KeyStore>) -> Self {
        Self {
            store,
            confirmer: Mutex::default(),
        }
    }

    /// The shell's confirmer key, read from the keychain or made there the
    /// first time.
    ///
    /// # Errors
    ///
    /// When there is no keychain, or it holds something that isn't a key.
    pub(crate) fn confirmer(&self) -> Result<Arc<Confirmer>, ConfirmerError> {
        let mut kept = self
            .confirmer
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        if let Some(confirmer) = kept.as_ref() {
            return Ok(Arc::clone(confirmer));
        }
        let confirmer = Arc::new(Confirmer::load_or_create(self.store.as_ref())?);
        *kept = Some(Arc::clone(&confirmer));
        Ok(confirmer)
    }
}

/// Tells the host that just started the shell's confirmer key, and notes in
/// shell.log what it did with it when that wasn't `registered`.
pub(crate) fn register<R: Runtime>(app: &AppHandle<R>, host: &AgentHost) {
    let state = app.state::<ConfirmerState>();
    let line = match state.confirmer() {
        Ok(confirmer) => registration_line(host.register_confirmer_key(&confirmer.notice())),
        Err(error) => Some(format!(
            "Approvals that need a yes will be declined: {error}."
        )),
    };
    if let Some(line) = line {
        halonic_shell_log::record("approvals", line);
    }
}

/// What shell.log says about the host's answer; `None` for `registered`.
/// The host keeps the first key forever, so `taken` names the fix in case
/// it keeps another one: this shell can't tell from the answer.
fn registration_line(result: Option<ConfirmerKeyResult>) -> Option<String> {
    match result {
        Some(ConfirmerKeyResult::Registered) => None,
        Some(ConfirmerKeyResult::Taken) => Some(format!(
            "The agent host already keeps a confirmer key. If approvals that need a yes are declined, that key isn't this computer's: {LOST_KEY_FIX}"
        )),
        Some(ConfirmerKeyResult::Refused) => Some(
            "The agent host refused the confirmer key, so approvals that need a yes will be declined; its log says why.".to_owned(),
        ),
        None => Some(
            "The agent host didn't answer the confirmer key, so approvals that need a yes may be declined.".to_owned(),
        ),
    }
}

#[cfg(test)]
#[path = "agent_host_confirmer_tests.rs"]
mod tests;
