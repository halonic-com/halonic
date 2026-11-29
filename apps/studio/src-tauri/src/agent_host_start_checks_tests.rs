//! The start checks are read once the host has started, and a slow or
//! failing security update holds up neither the start nor the page's answer.

use std::sync::mpsc::{self, Receiver};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use super::super::updates::DistroStartChecks;
use super::{AfterStart, Checks, StartChecks};

/// Long enough for a worker thread on a busy CI machine; the test never
/// waits it out when the code is right.
const ANSWER_WAIT: Duration = Duration::from_secs(30);

/// A distro whose `status` says the security updates are overdue, and whose
/// security updates end only when `held` gets a message, or at once when its
/// sender is gone, as an updater that failed or refused ends.
struct NotedDistro {
    held: Receiver<()>,
    asked: Arc<Mutex<Vec<&'static str>>>,
}

impl NotedDistro {
    fn note(&self, step: &'static str) {
        self.asked.lock().expect("the notes").push(step);
    }
}

impl AfterStart for NotedDistro {
    fn read_checks(&self) -> DistroStartChecks {
        self.note("checks");
        DistroStartChecks::unread()
    }

    fn security_update(&self) {
        self.note("security update");
        // A closed channel is the failed update: it ends at once.
        let _ended = self.held.recv();
    }
}

/// Requirement `agent-host-commands` (HAL-21484): with the host started in
/// the distro, a security update that hasn't ended holds up neither the
/// start nor the page's answer, which still says the updates are overdue;
/// the checks are read again once the update has ended.
#[test]
fn agent_host_commands_answer_the_checks_while_the_security_update_runs() {
    let (let_end, held) = mpsc::channel();
    let asked: Arc<Mutex<Vec<&'static str>>> = Arc::default();
    let checks = StartChecks::default();
    // Returns while the update is held: the start goes on without it.
    let worker = checks.read_after_start(NotedDistro {
        held,
        asked: Arc::clone(&asked),
    });
    assert_eq!(checks.wait(ANSWER_WAIT), Some(DistroStartChecks::unread()));
    let_end.send(()).expect("let the update end");
    worker.join().expect("the checks thread ends");
    assert_eq!(
        *asked.lock().expect("the notes"),
        ["checks", "security update", "checks"]
    );
    assert_eq!(checks.wait(ANSWER_WAIT), Some(DistroStartChecks::unread()));
}

/// Requirement `agent-host-commands` (HAL-21484): a security update that
/// fails leaves the updates marked overdue.
#[test]
fn agent_host_commands_keep_updates_overdue_after_a_failed_security_update() {
    let (let_end, held) = mpsc::channel::<()>();
    drop(let_end);
    let checks = StartChecks::default();
    let worker = checks.read_after_start(NotedDistro {
        held,
        asked: Arc::default(),
    });
    worker.join().expect("the checks thread ends");
    let answer = checks.wait(ANSWER_WAIT).expect("a distro's checks");
    let answer = serde_json::to_value(answer).expect("serializes");
    assert_eq!(answer["overdue"], true);
}

/// Requirement `agent-host-commands`: checks whose first read hasn't ended
/// in time count as overdue with no date.
#[test]
fn agent_host_commands_count_checks_not_read_in_time_as_overdue() {
    let checks = StartChecks::default();
    checks.set(Checks::Reading);
    assert_eq!(
        checks.wait(Duration::from_millis(1)),
        Some(DistroStartChecks::unread())
    );
}

/// Requirement `agent-host-commands`: a host beside the shell has no distro
/// to check.
#[test]
fn agent_host_commands_answer_no_checks_for_the_host_beside_the_shell() {
    let checks = StartChecks::default();
    checks.set(Checks::Reading);
    checks.no_distro();
    assert_eq!(checks.wait(ANSWER_WAIT), None);
}
