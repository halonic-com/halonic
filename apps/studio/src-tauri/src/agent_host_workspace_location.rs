//! Where the host sees an open workspace (HAL-22662): the
//! `agent_host_workspace_location` command. A host beside the shell sees the
//! page's own folder, so the page uses its own location. A host in Halonic's
//! WSL distro sees a Windows-drive folder only while the shell has it mounted
//! at `/mnt/halonic/<name>` and has named it to the host; the page then needs
//! that path to call the host's workspace routes.
//!
//! The shell keeps which folder it mounted under which name
//! ([`WorkspaceMounts`]). Mounting and naming come with the distro's
//! `project-mount` step; until then no folder is mounted, and the command
//! answers `null` for every folder.

use std::collections::HashMap;
use std::sync::Mutex;

use tauri::{AppHandle, Manager, Runtime};

use super::{AgentHostState, HostRefusal, Launch, host_runs_in_distro, poisoned};

/// Where the distro mounts a Windows-drive workspace, one folder per name
/// (requirement `sandbox-srt.wsl-projects`).
const MOUNT_ROOT: &str = "/mnt/halonic";

/// The Windows folders the shell mounted in the distro and named to the
/// host, each with its mount name.
#[derive(Default)]
pub struct WorkspaceMounts {
    names: Mutex<HashMap<String, String>>,
}

impl WorkspaceMounts {
    /// Records `folder` as mounted at `/mnt/halonic/<name>` and named to the
    /// host. Only after both: the page must never get a path the host
    /// doesn't serve.
    // The distro's mount step (HAL-22662) is its first caller outside tests.
    #[cfg_attr(not(test), allow(dead_code))]
    pub fn mounted(&self, folder: &str, name: &str) -> Result<(), HostRefusal> {
        let mut names = self.names.lock().map_err(|_| poisoned())?;
        names.insert(folder.to_owned(), name.to_owned());
        Ok(())
    }

    /// Forgets `folder`, before the shell closes it in the host and unmounts it.
    #[cfg_attr(not(test), allow(dead_code))]
    pub fn unmounting(&self, folder: &str) -> Result<(), HostRefusal> {
        let mut names = self.names.lock().map_err(|_| poisoned())?;
        names.remove(folder);
        Ok(())
    }

    /// The host's path of `folder`, or `None` when it isn't mounted.
    fn location(&self, folder: &str) -> Result<Option<String>, HostRefusal> {
        let names = self.names.lock().map_err(|_| poisoned())?;
        Ok(names.get(folder).map(|name| format!("{MOUNT_ROOT}/{name}")))
    }
}

/// The host's path of the open workspace `folder`: `None` when the host runs
/// beside the shell, so the page uses its own location; with the host in the
/// distro, `/mnt/halonic/<name>` when the shell mounted `folder` and named it
/// to the host, otherwise `None`.
#[tauri::command]
pub fn agent_host_workspace_location<R: Runtime>(
    app: AppHandle<R>,
    folder: String,
) -> Result<Option<String>, HostRefusal> {
    if !host_in_distro(&app) {
        return Ok(None);
    }
    app.state::<AgentHostState>()
        .inner()
        .workspace_mounts
        .location(&folder)
}

/// Whether the shell's host runs in the distro; tests say so by the stand-in
/// they start.
fn host_in_distro<R: Runtime>(app: &AppHandle<R>) -> bool {
    match &app.state::<AgentHostState>().inner().launch {
        Launch::Real => host_runs_in_distro(app),
        #[cfg(test)]
        Launch::Local(_) => false,
        #[cfg(test)]
        Launch::Distro(_) => true,
    }
}

#[cfg(test)]
#[path = "agent_host_workspace_location_tests.rs"]
mod tests;
