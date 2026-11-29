//! Whether the distro's security updates are overdue (security review W2,
//! HAL-5407), and whether it is the person's default WSL distro (W6,
//! HAL-12445): read each time the shell has started the host in the distro,
//! after the start (`agent_host_start_checks.rs`), and offered to the page,
//! which adds `security-updates-overdue` and `default-distro` to the sandbox
//! choice's residuals. Warnings only: the host starts either way.
//!
//! Also the clean-up of import mounts a crash left behind (HAL-5402), run
//! once before the host starts in the distro. Only the updater's fixed
//! `cleanup-import-mounts` step runs, as root; its result is logged and the
//! host starts whatever it says.
//!
//! And the security updates themselves (HAL-12444): the updater's fixed
//! `security-update` step, run once the host has started in the distro
//! (HAL-21484), so apt never holds up the start. The updater runs them at
//! most once a day, and not while a sandbox session runs; the result is
//! logged.
//!
//! The runtime this Studio pins is installed before them, in
//! `agent_host_runtime.rs` (HAL-14644, HAL-20594).

use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use halonic_agent_host::{
    RuntimeStep, SecurityUpdates, WslError, current_runtime, halonic_is_default,
    run_runtime_step_within, runtime_command, security_updates,
};
use serde::Serialize;
use tauri::{AppHandle, Manager, Runtime};

use super::{AgentHostState, HostRefusal, running_host};

/// What the shell read about the distro when it started the host there, for
/// the page. `overdue` and `last` are the security updates: `last` is when
/// they last ran, as the updater printed it, and `None` when there is no
/// date (they never ran, or the status didn't say). `is_default_distro` is
/// whether a plain `wsl` opens the distro.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DistroStartChecks {
    overdue: bool,
    last: Option<String>,
    is_default_distro: bool,
}

impl DistroStartChecks {
    /// The checks of a distro whose `status` wasn't read in time: overdue
    /// with no date, since a warning beats silence, and not the default.
    pub(super) fn unread() -> Self {
        Self {
            overdue: true,
            last: None,
            is_default_distro: false,
        }
    }

    /// The checks of a distro whose security updates ran this week, for tests.
    #[cfg(test)]
    pub(super) fn current() -> Self {
        Self {
            overdue: false,
            last: None,
            is_default_distro: false,
        }
    }
}

/// How long reading the updater's `status` may take. Installing the runtime
/// reads it while the host lock is held, so a hung `wsl.exe` must not hold
/// up every `agent_host_*` call.
const STATUS_LIMIT: Duration = Duration::from_secs(10);

/// How long reading WSL's default distro may take. A hung `wsl.exe` must not
/// keep the page waiting for its answer.
const DEFAULT_DISTRO_LIMIT: Duration = Duration::from_secs(10);

/// How long `agent_host_security_updates` waits for the first read of the
/// checks after the host started: both reads' limits, and a little for
/// `wsl.exe` to start.
const CHECKS_WAIT: Duration = STATUS_LIMIT
    .saturating_add(DEFAULT_DISTRO_LIMIT)
    .saturating_add(Duration::from_secs(5));

/// The updater's `status` and WSL's default distro, read for the distro
/// behind `wsl`. A status that can't be read in time counts as overdue with
/// no date: a warning beats silence. A default that can't be read counts as
/// not the distro, and is logged: telling the person to change their default
/// would be wrong advice when we don't know it.
pub(super) fn read_in_distro(wsl: &Path) -> DistroStartChecks {
    let mut checks = security_updates_in_distro(wsl, STATUS_LIMIT);
    checks.is_default_distro = default_distro(halonic_is_default(wsl, DEFAULT_DISTRO_LIMIT));
    checks
}

/// The security updates of the distro behind `wsl`, from the updater's
/// `status`, which is stopped after `limit`.
fn security_updates_in_distro(wsl: &Path, limit: Duration) -> DistroStartChecks {
    let status = runtime_command(wsl, RuntimeStep::Status)
        .and_then(|command| run_runtime_step_within(command, limit));
    answer(status, unix_now())
}

/// Whether the page is told the distro is the default, logging why when it
/// can't say.
fn default_distro(read: Result<Option<bool>, WslError>) -> bool {
    match read {
        Ok(Some(is_default)) => is_default,
        Ok(None) => {
            halonic_shell_log::record(
                "wsl",
                "default distro: WSL's list marks no default, so none is reported",
            );
            false
        }
        Err(error) => {
            halonic_shell_log::record(
                "wsl",
                format!("default distro: couldn't read WSL's list, so none is reported: {error}"),
            );
            false
        }
    }
}

/// How long the security updates may take before they are stopped. Enough
/// for a day's Debian security updates on a slow line; a stuck download
/// must not hold the updater's lock for good.
const SECURITY_UPDATE_LIMIT: Duration = Duration::from_secs(180);

/// Runs the distro's security updates, which the updater skips when they
/// ran in the last 24 hours, and logs what happened. Never fails: a step
/// that can't start, fails or takes longer than [`SECURITY_UPDATE_LIMIT`]
/// is logged, and `status` says how old the last updates are.
pub(super) fn run_security_update(wsl: &Path) {
    let result = runtime_command(wsl, RuntimeStep::SecurityUpdate)
        .and_then(|command| run_runtime_step_within(command, SECURITY_UPDATE_LIMIT));
    halonic_shell_log::record("wsl", security_update_log(result));
}

/// The log line for the security updates' ending: the updater's last line,
/// which says whether they were installed or skipped, after apt's own.
fn security_update_log(result: Result<String, WslError>) -> String {
    match result {
        Ok(printed) => {
            let last = printed.lines().rev().find(|line| !line.trim().is_empty());
            format!("security updates: {}", last.unwrap_or_default().trim())
        }
        Err(error) => {
            format!("security updates: they didn't finish, starting anyway: {error}")
        }
    }
}

/// How long the clean-up may take before the host starts without waiting
/// for it. Unmounting a Windows folder is quick; a stuck one must not hold
/// up start-up.
const CLEANUP_LIMIT: Duration = Duration::from_secs(20);

/// Removes the import mounts a crash left in the distro behind `wsl`, and
/// logs what it did. Never fails: a step that can't start, fails or takes
/// longer than [`CLEANUP_LIMIT`] is logged and the host starts anyway.
pub(super) fn clean_import_mounts(wsl: &Path) {
    let result = runtime_command(wsl, RuntimeStep::CleanupImportMounts)
        .and_then(|command| run_runtime_step_within(command, CLEANUP_LIMIT));
    halonic_shell_log::record("wsl", cleanup_log(result));
}

/// The log line for the clean-up's ending.
fn cleanup_log(result: Result<String, WslError>) -> String {
    match result {
        Ok(printed) => format!("import mounts: {}", printed.trim()),
        Err(error) => {
            format!("import mounts: the clean-up didn't finish, starting anyway: {error}")
        }
    }
}

/// How long the updater's `prepare` step may take: the clean-up's limit and
/// the status's, as when they ran apart.
const PREPARE_LIMIT: Duration = CLEANUP_LIMIT.saturating_add(STATUS_LIMIT);

/// How the updater's `prepare` step ended.
#[derive(Debug, PartialEq, Eq)]
enum Prepared {
    /// It ran: the clean-up's lines, and the current runtime its status named.
    Done {
        cleanup: String,
        current: Option<String>,
    },
    /// The distro's updater is older than the step and refused it as wrong
    /// use (exit 2).
    UnknownStep,
    /// It couldn't start, failed or ran out of time.
    Failed(WslError),
}

/// Reads what `prepare` printed: the clean-up's lines first, the status on
/// the last line.
fn prepared(result: Result<String, WslError>) -> Prepared {
    match result {
        Ok(printed) => {
            let printed = printed.trim_end();
            let (cleanup, status) = printed.rsplit_once('\n').unwrap_or(("", printed));
            Prepared::Done {
                cleanup: cleanup.trim().to_owned(),
                current: current_runtime(status),
            }
        }
        Err(WslError::Failed(Some(2))) => Prepared::UnknownStep,
        Err(error) => Prepared::Failed(error),
    }
}

/// Removes the import mounts a crash left in the distro behind `wsl` and
/// reads the current runtime from the updater's `status`, in one `wsl.exe`
/// call (HAL-21484), logging the clean-up. Never stops the start: an updater
/// older than the `prepare` step gets the clean-up as the call it had before,
/// and one that fails or runs out of time has that logged. Either way it
/// answers `None`, and the runtime's update reads `status` apart
/// (`agent_host_runtime.rs`).
pub(super) fn prepare_distro(wsl: &Path) -> Option<Option<String>> {
    let result = runtime_command(wsl, RuntimeStep::Prepare)
        .and_then(|command| run_runtime_step_within(command, PREPARE_LIMIT));
    match prepared(result) {
        Prepared::Done { cleanup, current } => {
            halonic_shell_log::record("wsl", cleanup_log(Ok(cleanup)));
            Some(current)
        }
        Prepared::UnknownStep => {
            halonic_shell_log::record(
                "wsl",
                "prepare: the distro's updater has no such step, so the clean-up and status run apart",
            );
            clean_import_mounts(wsl);
            None
        }
        Prepared::Failed(error) => {
            halonic_shell_log::record("wsl", cleanup_log(Err(error)));
            None
        }
    }
}

/// What the page is told for the updater's answer, before the default
/// distro is read.
fn answer(status: Result<String, WslError>, now: i64) -> DistroStartChecks {
    let (overdue, last) = match security_updates(status.as_deref().unwrap_or_default(), now) {
        SecurityUpdates::Current => (false, None),
        SecurityUpdates::Overdue { last } => (true, last),
    };
    DistroStartChecks {
        overdue,
        last,
        is_default_distro: false,
    }
}

fn unix_now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| {
            i64::try_from(elapsed.as_secs()).unwrap_or(i64::MAX)
        })
}

/// The start checks of the distro the host runs in: its security updates
/// and whether it is WSL's default distro, as last read after the shell
/// started that host, which this call starts when none runs. It waits up to
/// [`CHECKS_WAIT`] for the first read. `null` when the host runs beside the
/// shell: it has no distro. The name stays from when it carried the
/// security updates alone.
#[tauri::command]
pub async fn agent_host_security_updates<R: Runtime>(
    app: AppHandle<R>,
) -> Result<Option<DistroStartChecks>, HostRefusal> {
    running_host(&app).await?;
    let checks = app.state::<AgentHostState>().start_checks.clone();
    tauri::async_runtime::spawn_blocking(move || checks.wait(CHECKS_WAIT))
        .await
        .map_err(|error| HostRefusal::new("io", error))
}

#[cfg(test)]
#[path = "agent_host_updates_tests.rs"]
mod tests;
