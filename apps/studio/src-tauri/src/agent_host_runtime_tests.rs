//! What the log says about the distro's runtime at a start.

use halonic_agent_host::runtime_update::RuntimeEnding;

use super::runtime_log;

/// Requirement `distro-runtime`: an installed or already current runtime,
/// or a build that pins none, lets the host start, and the log says which.
#[test]
fn the_runtime_install_logs_what_it_did_and_lets_the_host_start() {
    let installed = RuntimeEnding::Installed {
        version: "0.1.1+0123456789ab".to_owned(),
    };
    assert_eq!(
        runtime_log(&installed),
        "runtime: installed 0.1.1+0123456789ab"
    );
    let current = RuntimeEnding::Current {
        version: "0.1.1+0123456789ab".to_owned(),
    };
    assert_eq!(
        runtime_log(&current),
        "runtime: 0.1.1+0123456789ab is current"
    );
    assert_eq!(
        runtime_log(&RuntimeEnding::NoPin),
        "runtime: this build pins none, keeping the distro's"
    );
    for ending in [installed, current, RuntimeEnding::NoPin] {
        assert!(ending.starts_host());
        assert!(!ending.update_waiting());
    }
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: a failed
/// update says "sandbox update waiting" in the log, and whether the host
/// starts anyway or stays stopped.
#[test]
fn a_failed_update_logs_sandbox_update_waiting() {
    let waiting = RuntimeEnding::Waiting {
        reason: "offline".to_owned(),
    };
    assert_eq!(
        runtime_log(&waiting),
        "runtime: sandbox update waiting, starting the host anyway: offline"
    );
    let held = RuntimeEnding::Held {
        reason: "offline".to_owned(),
    };
    assert_eq!(
        runtime_log(&held),
        "runtime: sandbox update waiting, the host stays stopped: offline"
    );
}
