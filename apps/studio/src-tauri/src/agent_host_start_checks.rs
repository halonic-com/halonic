//! The distro's start checks, read on a worker thread once the host there
//! has started (HAL-21484): the security updates (apt, up to a minute on the
//! first start of a day) and the updater's `status` and WSL's default distro
//! used to run before the start, under the host's lock. The board chose
//! (HAL-21469, option C) that the sandbox may start before that day's
//! security updates have run.
//!
//! The thread reads the checks first, so the page soon has its answer, then
//! runs the security updates and reads the checks again, so a later answer
//! says whether they ran. The updater refuses the updates while a sandbox
//! session runs; `status` then says how old the last ones are, and the page
//! warns once they are overdue.

use std::path::PathBuf;
use std::sync::{Arc, Condvar, Mutex, PoisonError};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use super::updates::{DistroStartChecks, read_in_distro, run_security_update};
use crate::open_timings::{self, StepTimes};

/// What runs in the distro once its host has started. A trait, so a test can
/// stand in for the distro.
pub(super) trait AfterStart: Send + 'static {
    /// The updater's `status` and WSL's default distro.
    fn read_checks(&self) -> DistroStartChecks;
    /// The distro's security updates. Never fails: the outcome is logged.
    fn security_update(&self);
}

/// The distro behind this `wsl.exe`.
pub(super) struct RealDistro(pub(super) PathBuf);

impl AfterStart for RealDistro {
    fn read_checks(&self) -> DistroStartChecks {
        read_in_distro(&self.0)
    }

    fn security_update(&self) {
        run_security_update(&self.0);
    }
}

/// Where the start checks stand.
#[derive(Debug, Default)]
enum Checks {
    /// The host runs beside the shell, or none has started: no distro.
    #[default]
    NoDistro,
    /// The host started in the distro; the first read hasn't ended.
    Reading,
    /// The latest read.
    Read(DistroStartChecks),
}

/// The checks, and which start they belong to: each start counts one up.
#[derive(Debug, Default)]
struct Latest {
    start: u64,
    checks: Checks,
}

/// The start checks of the host that runs, shared with the thread that
/// reads them.
#[derive(Debug, Default, Clone)]
pub(super) struct StartChecks(Arc<(Mutex<Latest>, Condvar)>);

impl StartChecks {
    /// Notes a host beside the shell, which has no distro to check.
    pub(super) fn no_distro(&self) {
        self.begin(Checks::NoDistro);
    }

    /// Notes that the host has started in the distro, then reads its checks,
    /// runs its security updates and reads the checks again on a worker
    /// thread. Returns at once, so neither holds up the start.
    /// A thread left from an earlier start never overwrites a later start's
    /// checks, such as after a move to the host beside the shell.
    pub(super) fn read_after_start(&self, distro: impl AfterStart) -> JoinHandle<()> {
        let start = self.begin(Checks::Reading);
        let checks = self.clone();
        std::thread::spawn(move || {
            let mut times = StepTimes::starting_at(Instant::now());
            let first = times.timed("checks", || distro.read_checks());
            checks.read(start, first);
            times.timed("security update", || distro.security_update());
            let again = times.timed("checks", || distro.read_checks());
            checks.read(start, again);
            open_timings::record(times.line("after the agent host started in the distro"));
        })
    }

    /// The checks for the page: `None` for no distro. Waits up to `limit`
    /// for the first read; one that hasn't ended by then counts as overdue
    /// with no date, as a `status` that couldn't be read does.
    pub(super) fn wait(&self, limit: Duration) -> Option<DistroStartChecks> {
        let (latest, changed) = &*self.0;
        let latest = latest.lock().unwrap_or_else(PoisonError::into_inner);
        let (latest, _) = changed
            .wait_timeout_while(latest, limit, |latest| {
                matches!(latest.checks, Checks::Reading)
            })
            .unwrap_or_else(PoisonError::into_inner);
        match &latest.checks {
            Checks::NoDistro => None,
            Checks::Reading => Some(DistroStartChecks::unread()),
            Checks::Read(checks) => Some(checks.clone()),
        }
    }

    /// Starts a new start's checks at `checks`, and answers which start it is.
    fn begin(&self, checks: Checks) -> u64 {
        self.update(|latest| {
            latest.start += 1;
            latest.checks = checks;
            latest.start
        })
    }

    /// Keeps `read` as the checks of `start`, unless a later start began.
    fn read(&self, start: u64, read: DistroStartChecks) {
        self.update(|latest| {
            if latest.start == start {
                latest.checks = Checks::Read(read);
            }
        });
    }

    // A poisoned lock still holds a whole `Latest`: each write sets both
    // fields before it unlocks.
    fn update<T>(&self, change: impl FnOnce(&mut Latest) -> T) -> T {
        let (latest, changed) = &*self.0;
        let mut latest = latest.lock().unwrap_or_else(PoisonError::into_inner);
        let answer = change(&mut *latest);
        changed.notify_all();
        answer
    }
}

#[cfg(test)]
#[path = "agent_host_start_checks_tests.rs"]
mod tests;
