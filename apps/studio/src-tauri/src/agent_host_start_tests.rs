//! The folders the host sweeps, why `wsl.exe` failed, and the refusal for a
//! distro without its runtime.

use halonic_agent_host::WslError;
use serde_json::json;

use super::super::progress::{FailureCause, StartFailure};
use super::{runtime_missing, sweep_roots, wsl_failure};

#[test]
fn start_status_keeps_the_exit_code_of_a_wsl_exe_that_failed() {
    assert_eq!(
        wsl_failure(&WslError::Failed(Some(4))),
        StartFailure {
            cause: FailureCause::WslFailed,
            exit_code: Some(4),
        }
    );
    assert_eq!(
        wsl_failure(&WslError::Start(String::new())),
        StartFailure::of(FailureCause::WslFailed)
    );
}

/// Requirements `agent-host-commands` and `start-status` (HAL-15158): a
/// distro left without a runtime refuses as `host_unavailable` with the
/// sandbox reason `runtime-missing`, and the start fails as `runtime_missing`.
#[test]
fn agent_host_commands_refuse_a_distro_without_its_runtime_as_runtime_missing() {
    let refusal =
        runtime_missing("the runtime couldn't be installed in Halonic's WSL distro".to_owned());
    assert_eq!(
        serde_json::to_value(&refusal).expect("serializes"),
        json!({
            "kind": "host_unavailable",
            "reason": "runtime-missing",
            "message": "the runtime couldn't be installed in Halonic's WSL distro",
        })
    );
    assert_eq!(
        refusal.failure,
        StartFailure::of(FailureCause::RuntimeMissing)
    );
    assert_eq!(
        serde_json::to_value(refusal.failure.cause).expect("serializes"),
        json!("runtime_missing")
    );
}

#[test]
fn agent_host_commands_sweep_the_profile_and_the_opened_folders() {
    let profile = std::env::temp_dir().join("profile");
    let acme = std::env::temp_dir().join("acme");
    assert_eq!(sweep_roots(&profile, &[]), std::slice::from_ref(&profile));
    assert_eq!(
        sweep_roots(&profile, std::slice::from_ref(&acme)),
        [profile, acme]
    );
}

#[cfg(windows)]
#[test]
fn agent_host_commands_sweep_opened_folders_without_the_long_path_prefix() {
    use std::path::PathBuf;

    let profile = PathBuf::from(r"C:\acme-profile"); // leak-guard: allow absolute-path made-up Windows path for a test
    let opened = PathBuf::from(r"\\?\D:\acme"); // leak-guard: allow absolute-path made-up Windows path for a test
    assert_eq!(
        sweep_roots(&profile, &[opened]),
        [profile, PathBuf::from(r"D:\acme")] // leak-guard: allow absolute-path made-up Windows path for a test
    );
}

/// Requirement `start-status`: a `wsl.exe` that doesn't list the distros
/// within the limit is stopped, and the start fails as `wsl_failed`, so the
/// host's lock is never held for longer.
#[cfg(unix)]
#[test]
#[allow(
    clippy::disallowed_methods,
    reason = "a test's programs share its console"
)]
fn start_status_says_wsl_failed_when_wsl_exe_does_not_list_in_time() {
    use std::time::{Duration, Instant};

    use super::distro_host_command_for;

    let wsl = std::env::temp_dir().join(format!("halonic-hung-wsl-{}", std::process::id()));
    // A child shell writes the stand-in, so this process never holds it
    // open for writing ("Text file busy", HAL-14102).
    let written = std::process::Command::new("/bin/sh")
        .args([
            "-c",
            "printf '#!/bin/sh\\nsleep 30\\n' > \"$1\" && chmod 700 \"$1\"",
            "sh",
        ])
        .arg(&wsl)
        .status()
        .expect("start the shell that writes the stand-in");
    assert!(written.success(), "write the stand-in: {written}");
    let started = Instant::now();
    let answer = distro_host_command_for(wsl.clone(), Duration::from_millis(200));
    let elapsed = started.elapsed();
    std::fs::remove_file(&wsl).expect("remove the stand-in");
    let Err(refusal) = answer else {
        panic!("a hung wsl.exe must refuse the start");
    };
    assert_eq!(refusal.failure, StartFailure::of(FailureCause::WslFailed));
    assert!(
        elapsed < Duration::from_secs(10),
        "gave up after {elapsed:?}"
    );
}

/// A distro that notes each step it is asked for.
#[derive(Default)]
struct NotedSteps {
    asked: std::cell::RefCell<Vec<&'static str>>,
}

impl super::DistroSteps for NotedSteps {
    type Host = ();

    fn clean_mounts(&self) {
        self.asked.borrow_mut().push("mounts");
    }

    fn install_runtime(&self) -> Result<(), super::HostRefusal> {
        self.asked.borrow_mut().push("runtime");
        Ok(())
    }

    fn copy_choice(&self) -> Result<(), super::HostRefusal> {
        self.asked.borrow_mut().push("copy");
        Ok(())
    }

    fn start(&self) -> Result<(), super::HostRefusal> {
        self.asked.borrow_mut().push("start");
        Ok(())
    }
}

/// Requirement `open-timings` (HAL-21484): the start in the distro times
/// `mounts`, `runtime`, `copy` and `start`, in that order, and neither the
/// security updates nor the checks: they run once the host has started.
#[test]
fn open_timings_name_no_security_update_or_checks_in_the_distro_start() {
    use std::time::Instant;

    use super::start_in_distro_timed;
    use crate::open_timings::StepTimes;

    let steps = NotedSteps::default();
    let mut times = StepTimes::starting_at(Instant::now());
    start_in_distro_timed(&steps, &mut times).expect("the host starts");
    assert_eq!(
        *steps.asked.borrow(),
        ["mounts", "runtime", "copy", "start"]
    );
    let line = times.line("the agent host started in the distro");
    assert!(!line.contains("security update"), "{line}");
    assert!(!line.contains("checks"), "{line}");
    let at = [": mounts ", ", runtime ", ", copy ", ", start "].map(|step| {
        line.find(step)
            .unwrap_or_else(|| panic!("{step} in {line}"))
    });
    assert!(at.is_sorted(), "{line}");
}
