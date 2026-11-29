//! The distro's runtime, updated by version (HAL-20583, design 5;
//! HAL-20594): before the host starts in the distro, the shell makes the
//! runtime this app pins `current` there, downloading it only when the
//! distro has another version (`halonic_agent_host::runtime_update`). A
//! runtime below the pin's `minRuntime` that couldn't be updated keeps the
//! host stopped; above it, the host starts on the distro's runtime. Either
//! way the log says "sandbox update waiting". The native sandbox has no
//! distro, so it never reaches this file and never fetches a part.

use std::cell::Cell;
use std::path::{Path, PathBuf};
use std::time::Duration;

use halonic_agent_host::parts::PartFetch;
use halonic_agent_host::runtime_update::{
    DistroRuntime, PartSource, RuntimeEnding, parts_folder, update_distro_runtime,
};
use halonic_agent_host::{
    BundledRuntime, RuntimeStep, WslError, current_runtime, run_runtime_step_within,
    runtime_command, update_runtime,
};
use tauri::{AppHandle, Manager, Runtime};

use super::choice::HostKind;
use super::{AgentHostState, HostRefusal};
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

/// Makes the app's pinned runtime the distro's `current`, for a host that
/// runs there, and logs how it ended. `None` for the native sandbox's host
/// ([`runtime_update_for`]). `prepared` is the current runtime the
/// `prepare` step already read, when it ran.
pub(super) fn update_runtime_in_distro<R: Runtime>(
    app: &AppHandle<R>,
    kind: HostKind,
    wsl: &Path,
    prepared: Option<Option<String>>,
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
    let distro = PreparedDistro {
        distro: &WslRuntime { wsl },
        prepared: Cell::new(prepared),
    };
    let ending = runtime_update_for(kind, &source, &distro);
    if let Some(ending) = &ending {
        halonic_shell_log::record("wsl", runtime_log(ending));
    }
    Ok(ending)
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
