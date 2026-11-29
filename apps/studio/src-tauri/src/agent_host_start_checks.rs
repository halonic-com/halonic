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

/// The start checks of the host that runs, shared with the thread that
/// reads them.
#[derive(Debug, Default, Clone)]
pub(super) struct StartChecks(Arc<(Mutex<Checks>, Condvar)>);

impl StartChecks {
    /// Notes a host beside the shell, which has no distro to check.
    pub(super) fn no_distro(&self) {
        self.set(Checks::NoDistro);
    }

    /// Notes that the host has started in the distro, then reads its checks,
    /// runs its security updates and reads the checks again on a worker
    /// thread. Returns at once, so neither holds up the start.
    pub(super) fn read_after_start(&self, distro: impl AfterStart) -> JoinHandle<()> {
        self.set(Checks::Reading);
        let checks = self.clone();
        std::thread::spawn(move || {
            let mut times = StepTimes::starting_at(Instant::now());
            checks.set(Checks::Read(times.timed("checks", || distro.read_checks())));
            times.timed("security update", || distro.security_update());
            checks.set(Checks::Read(times.timed("checks", || distro.read_checks())));
            open_timings::record(times.line("after the agent host started in the distro"));
        })
    }

    /// The checks for the page: `None` for no distro. Waits up to `limit`
    /// for the first read; one that hasn't ended by then counts as overdue
    /// with no date, as a `status` that couldn't be read does.
    pub(super) fn wait(&self, limit: Duration) -> Option<DistroStartChecks> {
        let (checks, changed) = &*self.0;
        let read = checks.lock().unwrap_or_else(PoisonError::into_inner);
        let (read, _) = changed
            .wait_timeout_while(read, limit, |read| matches!(read, Checks::Reading))
            .unwrap_or_else(PoisonError::into_inner);
        match &*read {
            Checks::NoDistro => None,
            Checks::Reading => Some(DistroStartChecks::unread()),
            Checks::Read(checks) => Some(checks.clone()),
        }
    }

    // A poisoned lock still holds a whole `Checks`: each write replaces it.
    fn set(&self, next: Checks) {
        let (checks, changed) = &*self.0;
        *checks.lock().unwrap_or_else(PoisonError::into_inner) = next;
        changed.notify_all();
    }
}

#[cfg(test)]
#[path = "agent_host_start_checks_tests.rs"]
mod tests;
