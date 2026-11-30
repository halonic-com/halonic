//! What the log and the page are told about the distro's runtime at a
//! start, and who may call the page's commands for it.

use std::cell::Cell;
use std::fs;
use std::io::Cursor;
use std::sync::Mutex;

use halonic_agent_host::parts::{FetchBody, FetchError, PartFetch, PartLocks};
use halonic_agent_host::runtime_update::{
    DistroRuntime, PartSource, RuntimeEnding, update_distro_runtime,
};
use halonic_agent_host::{BundledRuntime, WslError};

use serde_json::{Value, json};

use super::{
    HostKind, HostLocked, PreparedDistro, RuntimeUpdateStatus, runtime_log, runtime_update_for,
    status_for,
};

/// A download that records every URL it is asked for and sends nothing.
#[derive(Default)]
struct RecordingFetch {
    asked: Mutex<Vec<String>>,
}

impl PartFetch for RecordingFetch {
    fn open(&self, url: &str, _from: u64) -> Result<FetchBody, FetchError> {
        self.asked.lock().expect("the record").push(url.to_owned());
        Err(FetchError::Status(404))
    }
}

/// A distro on an old runtime that counts how often it is asked.
#[derive(Default)]
struct CountingDistro {
    calls: Mutex<u32>,
}

impl DistroRuntime for CountingDistro {
    fn current(&self) -> Result<Option<String>, WslError> {
        *self.calls.lock().expect("the count") += 1;
        Ok(Some("0.1.0+aaaaaaaaaaaa".to_owned()))
    }

    fn install(&self, _runtime: &BundledRuntime) -> Result<(), WslError> {
        *self.calls.lock().expect("the count") += 1;
        Ok(())
    }
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: the native
/// sandbox's host never reaches the download or the distro, even with a pin
/// for a newer runtime beside the app; the host in the distro does.
#[test]
fn the_native_sandbox_never_fetches_a_part() {
    let folder = std::env::temp_dir().join(format!("halonic-runtime-kind-{}", std::process::id()));
    let app = folder.join("app");
    fs::create_dir_all(&app).expect("a temporary folder");
    let pin = format!(
        r#"{{"version":"0.1.1+0123456789ab","sha256":"{}","size":18,"url":"https://github.com/halonic-com/halonic/releases/download/v0.1.1/halonic-runtime-0.1.1.tar.gz","minRuntime":"0.1.0"}}"#,
        "0".repeat(64)
    );
    fs::write(app.join("halonic-runtime.json"), pin).expect("the pin");
    let parts = folder.join("parts");
    let fetch = RecordingFetch::default();
    let locks = PartLocks::default();
    let source = PartSource {
        app_folder: &app,
        parts: &parts,
        locks: &locks,
        fetch: &fetch,
        wait: &|_| {},
    };
    let native = CountingDistro::default();
    let native_ending = runtime_update_for(HostKind::Local, &source, &native);
    let native_asked = fetch.asked.lock().expect("the record").len();
    let in_distro = CountingDistro::default();
    let distro_ending = runtime_update_for(HostKind::Distro, &source, &in_distro);
    let distro_asked = fetch.asked.lock().expect("the record").len();
    let _ = fs::remove_dir_all(&folder);

    assert_eq!(native_ending, None);
    assert_eq!(native_asked, 0);
    assert_eq!(*native.calls.lock().expect("the count"), 0);
    assert!(distro_ending.is_some_and(|ending| ending.update_waiting()));
    assert_eq!(distro_asked, 1);
}

const PART: &[u8] = b"a runtime archive\n";
/// The SHA-256 of [`PART`].
const PART_SHA: &str = "042110a7eb741c1bf4ebc3564b3eb31aae57b57a76ecba9a469fc6dffccdb9c2";
const PINNED: &str = "0.1.1+0123456789ab";

/// A download that sends [`PART`] and records whether the host's lock was
/// free while it ran.
struct LockWatchingFetch<'a> {
    host: &'a Mutex<()>,
    lock_free: Mutex<Vec<bool>>,
}

impl PartFetch for LockWatchingFetch<'_> {
    fn open(&self, _url: &str, _from: u64) -> Result<FetchBody, FetchError> {
        let free = self.host.try_lock().is_ok();
        self.lock_free.lock().expect("the record").push(free);
        Ok(FetchBody {
            start: 0,
            reader: Box::new(Cursor::new(PART)),
        })
    }
}

/// A distro on an old runtime until the install, which records whether the
/// host's lock was held for each step.
struct LockWatchingDistro<'a> {
    host: &'a Mutex<()>,
    installed: Mutex<bool>,
    lock_held: Mutex<Vec<(&'static str, bool)>>,
}

impl LockWatchingDistro<'_> {
    fn note(&self, step: &'static str) {
        let held = self.host.try_lock().is_err();
        self.lock_held
            .lock()
            .expect("the record")
            .push((step, held));
    }
}

impl DistroRuntime for LockWatchingDistro<'_> {
    fn current(&self) -> Result<Option<String>, WslError> {
        self.note("status");
        let installed = *self.installed.lock().expect("the install");
        let version = if installed {
            PINNED
        } else {
            "0.1.0+aaaaaaaaaaaa"
        };
        Ok(Some(version.to_owned()))
    }

    fn install(&self, _runtime: &BundledRuntime) -> Result<(), WslError> {
        self.note("install");
        *self.installed.lock().expect("the install") = true;
        Ok(())
    }
}

/// Requirement `studio.src-tauri.runtime-update-waiting` (HAL-21907): Try
/// again takes the host's lock for the `status` read and the install, never
/// while the part downloads, so other `agent_host_*` calls don't wait for it.
#[test]
fn try_again_downloads_without_the_host_lock() {
    let folder = std::env::temp_dir().join(format!("halonic-runtime-lock-{}", std::process::id()));
    let app = folder.join("app");
    fs::create_dir_all(&app).expect("a temporary folder");
    let pin = format!(
        r#"{{"version":"{PINNED}","sha256":"{PART_SHA}","size":{},"url":"https://github.com/halonic-com/halonic/releases/download/v0.1.1/halonic-runtime-0.1.1.tar.gz","minRuntime":"0.1.0"}}"#,
        PART.len()
    );
    fs::write(app.join("halonic-runtime.json"), pin).expect("the pin");
    let parts = folder.join("parts");
    let host = Mutex::new(());
    let fetch = LockWatchingFetch {
        host: &host,
        lock_free: Mutex::default(),
    };
    let locks = PartLocks::default();
    let source = PartSource {
        app_folder: &app,
        parts: &parts,
        locks: &locks,
        fetch: &fetch,
        wait: &|_| {},
    };
    let distro = LockWatchingDistro {
        host: &host,
        installed: Mutex::new(false),
        lock_held: Mutex::default(),
    };
    let ending = update_distro_runtime(
        &source,
        &HostLocked {
            distro: &distro,
            host: &host,
        },
    );
    let _ = fs::remove_dir_all(&folder);

    assert_eq!(
        ending,
        RuntimeEnding::Installed {
            version: PINNED.to_owned()
        }
    );
    assert_eq!(*fetch.lock_free.lock().expect("the record"), vec![true]);
    assert_eq!(
        *distro.lock_held.lock().expect("the record"),
        vec![("status", true), ("install", true)]
    );
}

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

/// Requirement `distro-runtime` (HAL-21484): the status the `prepare` step
/// read answers the first read without asking the distro, and a later read,
/// such as after a failed install, asks it again.
#[test]
fn the_prepared_status_answers_the_first_read_only() {
    let distro = CountingDistro::default();
    let prepared = PreparedDistro {
        distro: &distro,
        prepared: Cell::new(Some(Some("1.2.0".to_owned()))),
    };

    assert_eq!(prepared.current(), Ok(Some("1.2.0".to_owned())));
    assert_eq!(*distro.calls.lock().expect("the count"), 0);
    assert_eq!(
        prepared.current(),
        Ok(Some("0.1.0+aaaaaaaaaaaa".to_owned()))
    );
    assert_eq!(*distro.calls.lock().expect("the count"), 1);
}

/// Requirement `distro-runtime` (HAL-21484): when `prepare` didn't run, the
/// first read asks the distro, as before.
#[test]
fn without_a_prepared_status_the_distro_is_asked() {
    let distro = CountingDistro::default();
    let prepared = PreparedDistro {
        distro: &distro,
        prepared: Cell::new(None),
    };

    assert_eq!(
        prepared.current(),
        Ok(Some("0.1.0+aaaaaaaaaaaa".to_owned()))
    );
    assert_eq!(*distro.calls.lock().expect("the count"), 1);
}

/// Requirement `studio.src-tauri.runtime-update-waiting`: the page reads
/// "Sandbox update waiting" for a failed update, and whether the floor keeps
/// the host stopped; an update that worked waits for nothing.
#[test]
fn the_page_reads_whether_the_update_waits() {
    let status = |ending: &RuntimeEnding| {
        serde_json::to_value(RuntimeUpdateStatus::of(ending)).expect("JSON")
    };
    let reason = "offline".to_owned();
    assert_eq!(
        status(&RuntimeEnding::Waiting {
            reason: reason.clone()
        }),
        json!({"waiting": true, "hostStopped": false})
    );
    assert_eq!(
        status(&RuntimeEnding::Held { reason }),
        json!({"waiting": true, "hostStopped": true})
    );
    let installed = RuntimeEnding::Installed {
        version: "0.1.1+0123456789ab".to_owned(),
    };
    assert_eq!(
        status(&installed),
        json!({"waiting": false, "hostStopped": false})
    );
    assert_eq!(
        status(&RuntimeEnding::NoPin),
        json!({"waiting": false, "hostStopped": false})
    );
}

/// Requirement `studio.src-tauri.runtime-update-waiting`: a sandbox choice
/// that runs the host beside the shell shows no update waiting, even when
/// the host in the distro left one before the choice changed.
#[test]
fn the_native_sandbox_shows_no_update_waiting() {
    let held = RuntimeUpdateStatus::of(&RuntimeEnding::Held {
        reason: "offline".to_owned(),
    });
    assert_eq!(status_for(HostKind::Local, Some(held)), None);
    assert_eq!(status_for(HostKind::Distro, Some(held)), Some(held));
    assert_eq!(status_for(HostKind::Distro, None), None);
}

/// Requirement `studio.src-tauri.runtime-update-waiting`: only the app's
/// own local windows on Windows may read the update or run Retry, never the
/// Studio the computer serves.
#[test]
fn the_runtime_update_commands_are_granted_to_local_windows_on_windows_only() {
    let text = include_str!("../capabilities/desktop-runtime-update.json");
    let capability: Value = serde_json::from_str(text).expect("the capability is JSON");
    assert_eq!(capability["local"], true);
    assert_eq!(capability["windows"], json!(["main", "inbox", "messenger"]));
    assert!(capability.get("remote").is_none(), "{capability}");
    assert!(capability.get("webviews").is_none(), "{capability}");
    assert_eq!(capability["platforms"], json!(["windows"]));
    assert_eq!(
        capability["permissions"],
        json!([
            "allow-agent-host-runtime-update",
            "allow-agent-host-runtime-update-retry"
        ])
    );
}
