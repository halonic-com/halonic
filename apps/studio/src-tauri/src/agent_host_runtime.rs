//! The distro's runtime, updated by version (HAL-20583, design 5;
//! HAL-20594): before the host starts in the distro, the shell makes the
//! runtime this app pins `current` there, downloading it only when the
//! distro has another version (`halonic_agent_host::runtime_update`). A
//! runtime below the pin's `minRuntime` that couldn't be updated keeps the
//! host stopped; above it, the host starts on the distro's runtime. Either
//! way the page shows "The sandbox hasn't updated yet" with **Try again**,
//! which runs the update again (`agent_host_runtime_update_retry`). The
//! native sandbox has no distro, so it never fetches a part
//! ([`runtime_update_for`]).

use std::cell::Cell;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use halonic_agent_host::parts::{PartFetch, parts_folder};
use halonic_agent_host::runtime_update::{
    DistroRuntime, PartSource, RuntimeEnding, update_distro_runtime,
};
use halonic_agent_host::{
    BundledRuntime, RuntimeStep, WslError, current_runtime, run_runtime_step_within,
    runtime_command, update_runtime,
};
use serde::Serialize;
use tauri::{AppHandle, Manager, Runtime};

use super::choice::HostKind;
use super::start::{chosen_host, distro_host_command_for_real_wsl};
use super::{AgentHostState, HostRefusal, poisoned};
use crate::profile::cli_profile;

/// How long reading the updater's `status` may take. A hung `wsl.exe` must
/// not hold up the start.
const STATUS_LIMIT: Duration = Duration::from_secs(10);

/// How long installing the runtime may take before it is stopped: the
/// archive is sent and unpacked in the distro, which WSL may start first. A
/// stuck install must not hold up the start for good.
const RUNTIME_INSTALL_LIMIT: Duration = Duration::from_secs(300);

/// The distro behind `wsl.exe`, through the updater's fixed steps.
struct WslRuntime<'a> {
    wsl: &'a Path,
}

impl DistroRuntime for WslRuntime<'_> {
    fn current(&self) -> Result<Option<String>, WslError> {
        runtime_command(self.wsl, RuntimeStep::Status)
            .and_then(|command| run_runtime_step_within(command, STATUS_LIMIT))
            .map(|printed| current_runtime(&printed))
    }

    fn install(&self, runtime: &BundledRuntime) -> Result<(), WslError> {
        update_runtime(self.wsl, runtime, None, RUNTIME_INSTALL_LIMIT).map(|_| ())
    }
}

/// A distro whose current runtime the `prepare` step's `status` already
/// named (HAL-21484): the first read answers with it, so the start makes no
/// second `wsl.exe` call for it, and any later one, such as after a failed
/// install, asks the distro again.
pub(super) struct PreparedDistro<'a> {
    pub(super) distro: &'a dyn DistroRuntime,
    pub(super) prepared: Cell<Option<Option<String>>>,
}

impl DistroRuntime for PreparedDistro<'_> {
    fn current(&self) -> Result<Option<String>, WslError> {
        match self.prepared.take() {
            Some(current) => Ok(current),
            None => self.distro.current(),
        }
    }

    fn install(&self, runtime: &BundledRuntime) -> Result<(), WslError> {
        self.distro.install(runtime)
    }
}

/// A distro whose `status` reads and installs each take the host's lock
/// (HAL-21907), so they never run beside a start, while finding or
/// downloading the part runs without it: other `agent_host_*` calls don't
/// wait for a download, and the shared [`PartLocks`] already keeps one
/// download per part.
///
/// [`PartLocks`]: halonic_agent_host::parts::PartLocks
pub(super) struct HostLocked<'a, T> {
    pub(super) distro: &'a dyn DistroRuntime,
    pub(super) host: &'a Mutex<T>,
}

impl<T> HostLocked<'_, T> {
    fn locked<A>(&self, step: impl FnOnce() -> Result<A, WslError>) -> Result<A, WslError> {
        let _host = self
            .host
            .lock()
            .map_err(|_| WslError::Start("the sandbox's lock was poisoned".to_owned()))?;
        step()
    }
}

impl<T> DistroRuntime for HostLocked<'_, T> {
    fn current(&self) -> Result<Option<String>, WslError> {
        self.locked(|| self.distro.current())
    }

    /// Installs `runtime` unless the distro's `current` already is its
    /// version: the lock was free while the part downloaded, so a start may
    /// have installed it meanwhile, and its host now runs on it.
    fn install(&self, runtime: &BundledRuntime) -> Result<(), WslError> {
        self.locked(|| {
            if matches!(self.distro.current(), Ok(Some(current)) if current == runtime.version) {
                return Ok(());
            }
            self.distro.install(runtime)
        })
    }
}

/// Whether the caller of [`update_runtime_in_distro`] already holds the
/// host's lock, as a start does, or the update takes it for each step that
/// calls the distro ([`HostLocked`]), as **Try again** does.
#[derive(Debug, Clone, Copy)]
pub(super) enum HostLock {
    /// The caller holds it for the whole update.
    Held,
    /// Each `status` read and install takes it.
    Take,
}

/// Makes the app's pinned runtime the distro's `current`, for a host that
/// runs there, and logs how it ended. `None` for the native sandbox's host
/// ([`runtime_update_for`]). `prepared` is the current runtime the
/// `prepare` step already read, when it ran.
pub(super) fn update_runtime_in_distro<R: Runtime>(
    app: &AppHandle<R>,
    kind: HostKind,
    wsl: &Path,
    prepared: Option<Option<String>>,
    lock: HostLock,
) -> Result<Option<RuntimeEnding>, HostRefusal> {
    let app_folder = app_folder()?;
    let profile = cli_profile(app).map_err(HostRefusal::from)?;
    let parts = parts_folder(Path::new(&profile.root));
    let state = app.state::<AgentHostState>();
    let fetch = downloader(app);
    let source = PartSource {
        app_folder: &app_folder,
        parts: &parts,
        locks: &state.part_locks,
        fetch: fetch.as_ref(),
        wait: &std::thread::sleep,
    };
    let in_wsl = WslRuntime { wsl };
    let host_locked = HostLocked {
        distro: &in_wsl,
        host: &state.host,
    };
    let steps: &dyn DistroRuntime = match lock {
        HostLock::Held => &in_wsl,
        HostLock::Take => &host_locked,
    };
    let distro = PreparedDistro {
        distro: steps,
        prepared: Cell::new(prepared),
    };
    let ending = runtime_update_for(kind, &source, &distro);
    if let Some(ending) = &ending {
        halonic_shell_log::record("wsl", runtime_log(ending));
        state.runtime_update.keep(ending)?;
    }
    Ok(ending)
}

/// How the runtime's update last ended, as the page shows it: `waiting` for
/// "Sandbox update waiting" with Retry, and `hostStopped` when the distro's
/// runtime is below the floor, so the host stays stopped until it updates.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeUpdateStatus {
    waiting: bool,
    host_stopped: bool,
}

impl RuntimeUpdateStatus {
    /// The status `ending` leaves.
    pub(super) const fn of(ending: &RuntimeEnding) -> Self {
        Self {
            waiting: ending.update_waiting(),
            host_stopped: !ending.starts_host(),
        }
    }
}

/// The status the runtime's last update left, kept for the page; none
/// before the first start in the distro.
#[derive(Default)]
pub(super) struct RuntimeUpdateKept(Mutex<Option<RuntimeUpdateStatus>>);

impl RuntimeUpdateKept {
    fn keep(&self, ending: &RuntimeEnding) -> Result<(), HostRefusal> {
        *self.0.lock().map_err(|_| poisoned())? = Some(RuntimeUpdateStatus::of(ending));
        Ok(())
    }

    fn read(&self) -> Result<Option<RuntimeUpdateStatus>, HostRefusal> {
        Ok(*self.0.lock().map_err(|_| poisoned())?)
    }
}

/// What the page is told for the kept status and the host the sandbox
/// choice asks for: nothing for the native sandbox's host, which has no
/// runtime to update, even when an earlier host in the distro left one.
pub(super) fn status_for(
    kind: HostKind,
    kept: Option<RuntimeUpdateStatus>,
) -> Option<RuntimeUpdateStatus> {
    match kind {
        HostKind::Local => None,
        HostKind::Distro => kept,
    }
}

/// Whether the sandbox's runtime update waits, as the last start of the
/// host in the distro left it. Reads only: it never starts the host or
/// calls `wsl.exe`. `null` when the sandbox choice runs the host beside the
/// shell, or no start has updated the runtime yet.
#[tauri::command]
pub async fn agent_host_runtime_update<R: Runtime>(
    app: AppHandle<R>,
) -> Result<Option<RuntimeUpdateStatus>, HostRefusal> {
    tauri::async_runtime::spawn_blocking(move || {
        let (kind, _) = chosen_host(&app)?;
        let kept = app.state::<AgentHostState>().runtime_update.read()?;
        Ok(status_for(kind, kept))
    })
    .await
    .map_err(|error| HostRefusal::new("io", error))?
}

/// **Try again**: runs the runtime's update again, as a start would, for the
/// host the sandbox choice asks for, and answers the status it left. Its
/// `status` reads and install take the host's lock, so they never run beside
/// a start; the download doesn't ([`HostLocked`]). A host that runs keeps
/// running and takes the new runtime when it next starts; one the floor
/// stopped starts on the page's next check. `null` for the native sandbox,
/// which never fetches a part.
#[tauri::command]
pub async fn agent_host_runtime_update_retry<R: Runtime>(
    app: AppHandle<R>,
) -> Result<Option<RuntimeUpdateStatus>, HostRefusal> {
    tauri::async_runtime::spawn_blocking(move || {
        let (kind, _) = chosen_host(&app)?;
        if matches!(kind, HostKind::Local) {
            return Ok(None);
        }
        let (wsl, _) = distro_host_command_for_real_wsl()?;
        let ending = update_runtime_in_distro(&app, kind, &wsl, None, HostLock::Take)?;
        Ok(ending.as_ref().map(RuntimeUpdateStatus::of))
    })
    .await
    .map_err(|error| HostRefusal::new("io", error))?
}

/// The runtime update for a host of `kind`. Only the host in the distro has
/// a runtime part; the native sandbox's host never fetches one, so `None`
/// without touching the download or the distro.
pub(super) fn runtime_update_for(
    kind: HostKind,
    source: &PartSource<'_>,
    distro: &dyn DistroRuntime,
) -> Option<RuntimeEnding> {
    match kind {
        HostKind::Local => None,
        HostKind::Distro => Some(update_distro_runtime(source, distro)),
    }
}

/// The log line for how the runtime's update ended.
pub(super) fn runtime_log(ending: &RuntimeEnding) -> String {
    match ending {
        RuntimeEnding::NoPin => "runtime: this build pins none, keeping the distro's".to_owned(),
        RuntimeEnding::Current { version } => format!("runtime: {version} is current"),
        RuntimeEnding::Installed { version } => format!("runtime: installed {version}"),
        RuntimeEnding::Waiting { reason } => {
            format!("runtime: sandbox update waiting, starting the host anyway: {reason}")
        }
        RuntimeEnding::Held { reason } => {
            format!("runtime: sandbox update waiting, the host stays stopped: {reason}")
        }
    }
}

/// The shell's folder, where the app's pins are.
fn app_folder() -> Result<PathBuf, HostRefusal> {
    let shell = std::env::current_exe().map_err(|error| HostRefusal::new("io", error))?;
    shell
        .parent()
        .map(Path::to_path_buf)
        .ok_or_else(|| HostRefusal::new("io", "the app has no folder"))
}

#[cfg(desktop)]
fn downloader<R: Runtime>(app: &AppHandle<R>) -> Box<dyn PartFetch> {
    Box::new(crate::parts_download::PartDownloader::for_app(app))
}

/// A phone has no distro: nothing is ever downloaded there.
#[cfg(not(desktop))]
fn downloader<R: Runtime>(_app: &AppHandle<R>) -> Box<dyn PartFetch> {
    Box::new(NoDownload)
}

#[cfg(not(desktop))]
struct NoDownload;

#[cfg(not(desktop))]
impl PartFetch for NoDownload {
    fn open(
        &self,
        _url: &str,
        _from: u64,
    ) -> Result<halonic_agent_host::parts::FetchBody, halonic_agent_host::parts::FetchError> {
        Err(halonic_agent_host::parts::FetchError::Refused(
            "sandbox parts download only on a computer".to_owned(),
        ))
    }
}

#[cfg(test)]
#[path = "agent_host_runtime_tests.rs"]
mod tests;
