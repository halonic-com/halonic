//! The open Windows-drive workspaces of a host in Halonic's WSL distro
//! (HAL-22662, requirement `project-mounts`). The distro mounts no drive, so
//! before each call to that host the shell brings its mounts in line with
//! the folders the person has open:
//!
//! - a mounted folder that was closed: the page gets no path for it any
//!   more, the host is told to stop serving it and answers `noticed`, and
//!   only then is it unmounted;
//! - an open folder not mounted yet: it is mounted at `/mnt/halonic/<name>`,
//!   named to the host, and the page gets that path once the host answered
//!   `noticed`.
//!
//! So a folder the person closed stays mounted, and named to the host, until
//! the page next calls the host or the host stops; syncing as soon as a
//! folder closes is HAL-22719.
//!
//! When the host stops or exits, its mounts are unmounted before another
//! host starts; the new one gets every open folder mounted and named again.

use std::path::{Path, PathBuf};

use halonic_agent_host::{
    AgentHost, WslError, mount_project, project_mount_name, project_mount_path, unmount_project,
    windows_folder_allowed,
};
use tauri::{AppHandle, Runtime};

use super::start::opened_folders;
use super::workspace_location::WorkspaceMounts;
use super::{AgentHostState, HostRefusal};

/// Mounting and unmounting in the distro. A trait, so a test can stand in
/// for the distro.
pub(super) trait MountSteps {
    /// Mounts the Windows `folder` at `/mnt/halonic/<name>`.
    fn mount(&self, folder: &str, name: &str) -> Result<(), WslError>;
    /// Unmounts `/mnt/halonic/<name>`.
    fn unmount(&self, name: &str) -> Result<(), WslError>;
}

/// The host's side: told of a mount path, it answers whether it handled it
/// in time. A trait, so a test can stand in for the host.
pub(super) trait MountNotices {
    /// Names `path` to the host as a workspace.
    fn opened(&self, path: &str) -> bool;
    /// Tells the host to stop serving `path`.
    fn closed(&self, path: &str) -> bool;
}

impl MountNotices for AgentHost {
    fn opened(&self, path: &str) -> bool {
        self.name_mounted_workspace(path)
    }

    fn closed(&self, path: &str) -> bool {
        self.close_mounted_workspace(path)
    }
}

/// The real distro behind `wsl.exe`.
struct DistroMounts<'a>(&'a Path);

impl MountSteps for DistroMounts<'_> {
    fn mount(&self, folder: &str, name: &str) -> Result<(), WslError> {
        mount_project(self.0, folder, name).map(drop)
    }

    fn unmount(&self, name: &str) -> Result<(), WslError> {
        unmount_project(self.0, name)
    }
}

/// Brings the running `host`'s mounts in line with the open folders; nothing
/// for a host beside the shell.
pub(super) fn sync_running_host<R: Runtime>(
    app: &AppHandle<R>,
    state: &AgentHostState,
    host: &AgentHost,
) -> Result<(), HostRefusal> {
    let mounts = &state.workspace_mounts;
    let Some(wsl) = mounts.distro()? else {
        return Ok(());
    };
    let open = windows_folders(&opened_folders(app));
    sync_mounts(mounts, &open, &DistroMounts(&wsl), host)
}

/// Unmounts what the host that stopped or exited had mounted, before
/// another starts; it serves nothing any more, so it needs no notice. A
/// mount left by a failed unmount is cleaned up by the distro's `prepare`
/// at the next start.
pub(super) fn unmount_stopped_host(state: &AgentHostState) -> Result<(), HostRefusal> {
    let (distro, names) = state.workspace_mounts.forget_all()?;
    let Some(wsl) = distro else {
        return Ok(());
    };
    let steps = DistroMounts(&wsl);
    for name in names {
        log_step("unmount", &name, steps.unmount(&name));
    }
    Ok(())
}

/// The open folders on a Windows drive (already without the long-path
/// prefix): only those can be mounted. A folder inside the distro needs no
/// mount.
fn windows_folders(opened: &[PathBuf]) -> Vec<String> {
    opened
        .iter()
        .filter_map(|folder| folder.to_str())
        .filter(|folder| windows_folder_allowed(folder))
        .map(str::to_owned)
        .collect()
}

/// Closes each mounted folder that isn't in `open` any more, then mounts
/// each folder in `open` that isn't mounted yet.
pub(super) fn sync_mounts(
    mounts: &WorkspaceMounts,
    open: &[String],
    steps: &impl MountSteps,
    host: &impl MountNotices,
) -> Result<(), HostRefusal> {
    for (folder, name) in mounts.entries()? {
        if !open.contains(&folder) {
            close_mount(mounts, &folder, &name, steps, host)?;
        }
    }
    for folder in open {
        if mounts.location(folder)?.is_none() && !mounts.given_up(folder)? {
            open_mount(mounts, folder, steps, host)?;
        }
    }
    Ok(())
}

/// The page gets no path for `folder` from here on; then the host is told
/// and the folder unmounted. A host that doesn't answer in time has stopped
/// or hangs: the folder is unmounted all the same, since the person closed
/// it, but its name stays held, as the host may still serve it.
fn close_mount(
    mounts: &WorkspaceMounts,
    folder: &str,
    name: &str,
    steps: &impl MountSteps,
    host: &impl MountNotices,
) -> Result<(), HostRefusal> {
    mounts.unmounting(folder)?;
    if !host.closed(&project_mount_path(name)) {
        halonic_shell_log::record(
            "wsl",
            format!("project mount {name}: the host didn't answer the close in time"),
        );
        mounts.hold(name)?;
    }
    log_step("unmount", name, steps.unmount(name));
    Ok(())
}

/// Mounts `folder` under a name no other mount has, names it to the host,
/// and gives the page its path once the host answered. A folder the distro
/// can't mount, or the host doesn't answer for, isn't tried again for this
/// host; a mount the host didn't answer for is unmounted again, and its
/// name held until the host stops.
fn open_mount(
    mounts: &WorkspaceMounts,
    folder: &str,
    steps: &impl MountSteps,
    host: &impl MountNotices,
) -> Result<(), HostRefusal> {
    let taken = mounts.taken_names()?;
    let name = project_mount_name(folder, |name| taken.contains(name));
    let mounted = steps.mount(folder, &name);
    let failed = mounted.is_err();
    log_step("mount", &name, mounted);
    if failed {
        return mounts.give_up(folder);
    }
    if host.opened(&project_mount_path(&name)) {
        return mounts.mounted(folder, &name);
    }
    halonic_shell_log::record(
        "wsl",
        format!("project mount {name}: the host didn't answer in time"),
    );
    mounts.give_up(folder)?;
    mounts.hold(&name)?;
    log_step("unmount", &name, steps.unmount(&name));
    Ok(())
}

/// Logs how a mount step ended; the mount name only, never the folder.
fn log_step(step: &str, name: &str, result: Result<(), WslError>) {
    let line = match result {
        Ok(()) => format!("project mount {name}: {step} done"),
        Err(error) => format!("project mount {name}: {step} failed: {error}"),
    };
    halonic_shell_log::record("wsl", line);
}

#[cfg(test)]
#[path = "agent_host_project_mounts_tests.rs"]
mod tests;
