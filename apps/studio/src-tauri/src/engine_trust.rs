//! The trust record a background engine's secret broker checks (HAL-18246).
//! It is keyed on the folder the engine runs in, by its real path, never on
//! the location string a window sent: the engine reads its own trust record
//! under its real path, as Node's `realpath` gives it, so the broker reads
//! that same record. A link that is later pointed elsewhere then changes
//! nothing about which record the broker checks.

use std::path::{Path, PathBuf};

use halonic_git_guard::plain_path;
use halonic_secret_broker::TrustRecord;
use halonic_trust_store::FileTrustStore;

/// The trust record for the engine of `workspace`, a folder's real path as
/// the shell's opened folders checked it, in the trust store at
/// `trust_folder`. Fails when the path isn't UTF-8, so it can't name a
/// record the engine would read.
pub fn broker_trust(trust_folder: PathBuf, workspace: &Path) -> Result<TrustRecord, String> {
    // Node never writes Windows' long-path prefix, so the record's key
    // drops it as the engine's own `realpath` does.
    let real_path = plain_path(workspace)
        .into_string()
        .map_err(|_| "the workspace's real path isn't UTF-8".to_owned())?;
    Ok(TrustRecord::for_workspace(
        FileTrustStore::new(trust_folder),
        real_path,
        workspace.to_owned(),
    ))
}

#[cfg(test)]
#[path = "engine_trust_tests.rs"]
mod tests;
