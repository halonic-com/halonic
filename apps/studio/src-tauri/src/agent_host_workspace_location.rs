//! Where the host sees an open workspace (HAL-22662): the
//! `agent_host_workspace_location` command. A host beside the shell sees the
//! page's own folder, so the page uses its own location. A host in Halonic's
//! WSL distro sees a Windows-drive folder only while the shell has it mounted
//! at `/mnt/halonic/<name>` and has named it to the host; the page then needs
//! that path to call the host's workspace routes.
//!
//! The shell keeps which folder it mounted under which name
//! ([`WorkspaceMounts`]); `agent_host_project_mounts.rs` mounts and names
//! them.

use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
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
    /// `wsl.exe` of the distro the running host started in; `None` while no
    /// host runs there.
    distro: Mutex<Option<PathBuf>>,
    /// The folders the running host didn't answer for in time: not mounted
    /// again for it, so a hung host never holds every call.
    given_up: Mutex<HashSet<String>>,
    /// The names whose open or close the running host didn't answer in
    /// time: it may still serve an old workspace there, so no other folder
    /// gets them until the host stops.
    held: Mutex<HashSet<String>>,
}

impl WorkspaceMounts {
    /// Records `folder` as mounted at `/mnt/halonic/<name>` and named to the
    /// host. Only after both: the page must never get a path the host
    /// doesn't serve.
    pub fn mounted(&self, folder: &str, name: &str) -> Result<(), HostRefusal> {
        let mut names = self.names.lock().map_err(|_| poisoned())?;
        names.insert(folder.to_owned(), name.to_owned());
        Ok(())
    }

    /// Forgets `folder`, before the shell closes it in the host and unmounts it.
    pub fn unmounting(&self, folder: &str) -> Result<(), HostRefusal> {
        let mut names = self.names.lock().map_err(|_| poisoned())?;
        names.remove(folder);
        Ok(())
    }

    /// Each mounted folder with its mount name.
    pub(super) fn entries(&self) -> Result<Vec<(String, String)>, HostRefusal> {
        let names = self.names.lock().map_err(|_| poisoned())?;
        Ok(names
            .iter()
            .map(|(folder, name)| (folder.clone(), name.clone()))
            .collect())
    }

    /// The names no new mount may take: those mounted, and those held.
    pub(super) fn taken_names(&self) -> Result<HashSet<String>, HostRefusal> {
        let mut taken = self.held.lock().map_err(|_| poisoned())?.clone();
        let names = self.names.lock().map_err(|_| poisoned())?;
        taken.extend(names.values().cloned());
        Ok(taken)
    }

    /// Keeps `name` from every other folder until the host stops, since the
    /// host didn't answer for it in time.
    pub(super) fn hold(&self, name: &str) -> Result<(), HostRefusal> {
        self.held
            .lock()
            .map_err(|_| poisoned())?
            .insert(name.to_owned());
        Ok(())
    }

    /// Forgets every folder, the distro, the folders given up on and the
    /// names held, as the host stopped, and answers the distro and the names
    /// it had mounted.
    pub(super) fn forget_all(&self) -> Result<(Option<PathBuf>, Vec<String>), HostRefusal> {
        let mut names = self.names.lock().map_err(|_| poisoned())?;
        let distro = self.distro.lock().map_err(|_| poisoned())?.take();
        self.given_up.lock().map_err(|_| poisoned())?.clear();
        self.held.lock().map_err(|_| poisoned())?.clear();
        Ok((distro, names.drain().map(|(_, name)| name).collect()))
    }

    /// Notes the distro a new host started in, `None` for one beside the shell.
    pub(super) fn host_started(&self, distro: Option<PathBuf>) -> Result<(), HostRefusal> {
        *self.distro.lock().map_err(|_| poisoned())? = distro;
        Ok(())
    }

    /// `wsl.exe` of the distro the running host started in.
    pub(super) fn distro(&self) -> Result<Option<PathBuf>, HostRefusal> {
        Ok(self.distro.lock().map_err(|_| poisoned())?.clone())
    }

    /// Notes that the running host didn't answer for `folder` in time.
    pub(super) fn give_up(&self, folder: &str) -> Result<(), HostRefusal> {
        self.given_up
            .lock()
            .map_err(|_| poisoned())?
            .insert(folder.to_owned());
        Ok(())
    }

    /// Whether the running host didn't answer for `folder` in time.
    pub(super) fn given_up(&self, folder: &str) -> Result<bool, HostRefusal> {
        Ok(self
            .given_up
            .lock()
            .map_err(|_| poisoned())?
            .contains(folder))
    }

    /// The host's path of `folder`, or `None` when it isn't mounted.
    pub(super) fn location(&self, folder: &str) -> Result<Option<String>, HostRefusal> {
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
