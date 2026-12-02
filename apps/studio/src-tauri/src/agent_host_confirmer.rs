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

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use halonic_agent_host::{AgentHost, ConfirmerKeyResult};
use halonic_approval_confirmer::{Confirmer, ConfirmerError, KeyStore, LOST_KEY_FIX};
use halonic_keychain::DesktopKeychain;
use tauri::{AppHandle, Manager, Runtime};

use crate::profile::cli_profile;

/// The host id a signed answer names, as the host's `localApprovalHostId`
/// (`apps/agent-host/src/approvals/host-approvals.ts`): one host serves one
/// profile on this computer.
pub(crate) const LOCAL_HOST_ID: &str = "this-computer";

/// The shell's confirmer key, read or made once it is first needed, and
/// the approvals it has asked the person about.
pub(crate) struct ConfirmerState {
    store: Arc<dyn KeyStore>,
    /// The key once it was read or made. A failure isn't kept, so a
    /// keychain unlocked later is found on the next start of a host.
    confirmer: Mutex<Option<Arc<Confirmer>>>,
    /// The approvals already asked about, so two answers waiting together
    /// never show one approval twice.
    asked: Mutex<HashSet<String>>,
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
            asked: Mutex::default(),
        }
    }

    /// Whether the person hasn't been asked about the approval `id` yet;
    /// it counts as asked from now on.
    pub(crate) fn claim(&self, id: &str) -> bool {
        self.asked
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .insert(id.to_owned())
    }

    /// Drops the approval `id` from those asked about, once it has ended.
    pub(crate) fn forget(&self, id: &str) {
        self.asked
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .remove(id);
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

/// The host's approvals folder in its profile, as `approvalsFolderName` in
/// `apps/agent-host/src/approvals/host-approval-desk.ts` names it.
const APPROVALS_FOLDER: &str = "approvals";

/// The key the host keeps in that folder, as `keyFileName` in
/// `packages/adapters/fs-node/src/confirmer-keys-store.ts` names it.
const KEY_FILE: &str = "confirmer-key.json";

/// What **Show folder** shows for the profile at `root`: the host's key
/// file, or its approvals folder when the file is gone; `None` when there
/// is neither.
fn key_item_to_reveal(root: &Path) -> Option<PathBuf> {
    let folder = root.join(APPROVALS_FOLDER);
    let file = folder.join(KEY_FILE);
    if file.is_file() {
        return Some(file);
    }
    folder.is_dir().then_some(folder)
}

/// Shows the host's approval key file in the file manager, for the Inbox's
/// **Show folder** on an approve the host refused for another computer's
/// key (HAL-22639). The path comes from the CLI's profile, as the host
/// beside the shell gets it, never from the page. Answers whether there was
/// a file or folder to show. A failure carries only the OS's reason: the
/// card already says it couldn't show the folder (HAL-22785).
#[tauri::command]
pub async fn approval_key_reveal<R: Runtime>(app: AppHandle<R>) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let profile = cli_profile(&app).map_err(|problem| problem.to_string())?;
        let Some(item) = key_item_to_reveal(Path::new(&profile.root)) else {
            return Ok(false);
        };
        tauri_plugin_opener::reveal_item_in_dir(&item)
            .map(|()| true)
            .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg(test)]
#[path = "agent_host_confirmer_tests.rs"]
mod tests;
