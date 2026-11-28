//! The runtime's update by version against a stand-in distro and an
//! in-process download. Requirement
//! `studio.src-tauri.runtime-update-by-version`.

use std::fs;
use std::io::Cursor;
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};

use super::{DistroRuntime, PartSource, RuntimeEnding, at_or_above, update_distro_runtime};
use crate::bundled_runtime::BundledRuntime;
use crate::parts::{FetchBody, FetchError, PartFetch, PartKind, PartLocks, PartPin, cached_path};
use crate::wsl::WslError;

const PART: &[u8] = b"a runtime archive\n";
/// The SHA-256 of [`PART`].
const PART_SHA: &str = "042110a7eb741c1bf4ebc3564b3eb31aae57b57a76ecba9a469fc6dffccdb9c2";
const PINNED: &str = "0.1.1+0123456789ab";
const URL: &str =
    "https://github.com/halonic-com/halonic/releases/download/v0.1.1/halonic-runtime-0.1.1.tar.gz";
const FLOOR: &str = "0.1.0";

static NEXT_FOLDER: AtomicU32 = AtomicU32::new(0);

/// A folder in the system's temporary folder, removed when the test ends.
struct TempFolder(PathBuf);

impl TempFolder {
    fn new() -> Self {
        let number = NEXT_FOLDER.fetch_add(1, Ordering::Relaxed);
        let name = format!("halonic-runtime-update-{}-{number}", std::process::id());
        let path = std::env::temp_dir().join(name);
        fs::create_dir_all(path.join("app")).expect("a temporary folder");
        Self(path)
    }

    fn app(&self) -> PathBuf {
        self.0.join("app")
    }

    fn parts(&self) -> PathBuf {
        self.0.join("parts")
    }

    /// Writes the app's runtime pin, as the installer ships it.
    fn pin(&self, floor: &str) {
        let pin = format!(
            r#"{{"version":"{PINNED}","sha256":"{PART_SHA}","size":{},"url":"{URL}","minRuntime":"{floor}"}}"#,
            PART.len()
        );
        fs::write(self.app().join("halonic-runtime.json"), pin).expect("the pin");
    }
}

impl Drop for TempFolder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// The in-process download: answers each call with the next reply and
/// records the URLs it was asked for. A call with no reply left fails the
/// test.
struct Fixture {
    replies: Mutex<Vec<Result<Vec<u8>, FetchError>>>,
    asked: Mutex<Vec<String>>,
}

impl Fixture {
    fn new(replies: Vec<Result<Vec<u8>, FetchError>>) -> Self {
        Self {
            replies: Mutex::new(replies),
            asked: Mutex::default(),
        }
    }

    /// A download that must never be asked for anything.
    fn none() -> Self {
        Self::new(Vec::new())
    }

    fn asked(&self) -> Vec<String> {
        self.asked.lock().expect("the record").clone()
    }
}

impl PartFetch for Fixture {
    fn open(&self, url: &str, _from: u64) -> Result<FetchBody, FetchError> {
        self.asked.lock().expect("the record").push(url.to_owned());
        let mut replies = self.replies.lock().expect("the replies");
        assert!(!replies.is_empty(), "an unexpected download of {url}");
        replies.remove(0).map(|body| FetchBody {
            start: 0,
            reader: Box::new(Cursor::new(body)),
        })
    }
}

/// What the updater's `status` names as `current`.
#[derive(Clone)]
enum Status {
    Unreadable,
    Version(Option<&'static str>),
}

/// The distro: its `status`, and an install that makes the runtime
/// `current` unless it fails.
struct Distro {
    /// Answers given before `status`, one per read.
    first_reads: Mutex<Vec<Status>>,
    status: Mutex<Status>,
    install_fails: bool,
    installed: Mutex<Vec<BundledRuntime>>,
}

impl Distro {
    fn on(current: Option<&'static str>) -> Self {
        Self {
            first_reads: Mutex::default(),
            status: Mutex::new(Status::Version(current)),
            install_fails: false,
            installed: Mutex::default(),
        }
    }

    fn failing_install(current: Option<&'static str>) -> Self {
        Self {
            install_fails: true,
            ..Self::on(current)
        }
    }

    fn installed(&self) -> Vec<String> {
        let installed = self.installed.lock().expect("the installs");
        installed
            .iter()
            .map(|runtime| runtime.version.clone())
            .collect()
    }
}

impl DistroRuntime for Distro {
    fn current(&self) -> Result<Option<String>, WslError> {
        let mut first_reads = self.first_reads.lock().expect("the reads");
        let answer = if first_reads.is_empty() {
            self.status.lock().expect("the status").clone()
        } else {
            first_reads.remove(0)
        };
        match answer {
            Status::Unreadable => Err(WslError::Archive("status timed out".to_owned())),
            Status::Version(version) => Ok(version.map(str::to_owned)),
        }
    }

    fn install(&self, runtime: &BundledRuntime) -> Result<(), WslError> {
        if self.install_fails {
            return Err(WslError::Archive("the install was stopped".to_owned()));
        }
        assert_eq!(fs::read(&runtime.archive).expect("the archive"), PART);
        self.installed
            .lock()
            .expect("the installs")
            .push(runtime.clone());
        *self.status.lock().expect("the status") = Status::Version(Some(PINNED));
        Ok(())
    }
}

fn update(folder: &TempFolder, fetch: &dyn PartFetch, distro: &Distro) -> RuntimeEnding {
    let source = PartSource {
        app_folder: &folder.app(),
        parts: &folder.parts(),
        locks: &PartLocks::default(),
        fetch,
        wait: &|_| {},
    };
    update_distro_runtime(&source, distro)
}

fn not_found() -> Result<Vec<u8>, FetchError> {
    Err(FetchError::Status(404))
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: the distro's
/// `current` is the pinned version, so nothing is downloaded or installed.
#[test]
fn the_same_runtime_version_downloads_nothing() {
    let folder = TempFolder::new();
    folder.pin(FLOOR);
    let distro = Distro::on(Some(PINNED));
    let ending = update(&folder, &Fixture::none(), &distro);
    assert_eq!(
        ending,
        RuntimeEnding::Current {
            version: PINNED.to_owned()
        }
    );
    assert!(distro.installed().is_empty());
    assert!(!ending.update_waiting());
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: after the
/// restart, a new runtime version downloads once, from the new app's pin,
/// installs, and its downloaded copy is deleted; the next start downloads
/// nothing.
#[test]
fn a_new_version_downloads_once_with_the_new_apps_pin() {
    let folder = TempFolder::new();
    folder.pin(FLOOR);
    let distro = Distro::on(Some("0.1.0+aaaaaaaaaaaa"));
    let fixture = Fixture::new(vec![Ok(PART.to_vec())]);
    let ending = update(&folder, &fixture, &distro);
    assert_eq!(
        ending,
        RuntimeEnding::Installed {
            version: PINNED.to_owned()
        }
    );
    assert_eq!(
        update(&folder, &fixture, &distro),
        RuntimeEnding::Current {
            version: PINNED.to_owned()
        }
    );
    assert_eq!(fixture.asked(), vec![URL.to_owned()]);
    assert_eq!(distro.installed(), vec![PINNED.to_owned()]);
    let pin = pinned();
    assert!(!cached_path(&folder.parts(), PartKind::Runtime, &pin).exists());
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: an update's
/// `latest.json`, beside the app or in the profile, names another runtime;
/// only the app's own pin is downloaded.
#[test]
fn nothing_is_downloaded_from_latest_json() {
    let folder = TempFolder::new();
    folder.pin(FLOOR);
    let latest = r#"{"version":"0.1.2","runtime":{"version":"0.1.2","url":"https://github.com/halonic-com/halonic/releases/download/v0.1.2/halonic-runtime-0.1.2.tar.gz"}}"#;
    fs::write(folder.app().join("latest.json"), latest).expect("latest.json");
    fs::create_dir_all(folder.parts()).expect("the parts folder");
    fs::write(folder.parts().join("latest.json"), latest).expect("latest.json");
    let distro = Distro::on(Some("0.1.0+aaaaaaaaaaaa"));
    let fixture = Fixture::new(vec![Ok(PART.to_vec())]);
    update(&folder, &fixture, &distro);
    assert_eq!(fixture.asked(), vec![URL.to_owned()]);
    assert_eq!(distro.installed(), vec![PINNED.to_owned()]);
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: a runtime
/// below `minRuntime` whose update fails never starts the host, and the
/// sandbox reports the update waiting.
#[test]
fn a_runtime_below_the_floor_never_starts_the_host() {
    let folder = TempFolder::new();
    folder.pin("0.1.1");
    let distro = Distro::on(Some("0.1.0+aaaaaaaaaaaa"));
    let ending = update(&folder, &Fixture::new(vec![not_found()]), &distro);
    assert!(matches!(ending, RuntimeEnding::Held { .. }), "{ending:?}");
    assert!(!ending.starts_host());
    assert!(ending.update_waiting());
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: a
/// `halonic-runtime rollback` to a runtime below the floor, with the pinned
/// one out of reach, leaves the host stopped.
#[test]
fn a_rollback_below_the_floor_leaves_the_host_stopped() {
    let folder = TempFolder::new();
    folder.pin(FLOOR);
    let rolled_back = Distro::failing_install(Some("0.0.9+bbbbbbbbbbbb"));
    let ending = update(
        &folder,
        &Fixture::new(vec![Ok(PART.to_vec())]),
        &rolled_back,
    );
    assert!(matches!(ending, RuntimeEnding::Held { .. }), "{ending:?}");
    assert!(!ending.starts_host());
    assert!(ending.update_waiting());
}

/// Requirements `distro-runtime` and
/// `studio.src-tauri.runtime-update-by-version`: a distro with no runtime
/// and a failed update leaves the host stopped.
#[test]
fn no_runtime_and_a_failed_update_leaves_the_host_stopped() {
    let folder = TempFolder::new();
    folder.pin(FLOOR);
    let ending = update(&folder, &Fixture::new(vec![not_found()]), &Distro::on(None));
    assert!(!ending.starts_host());
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: a failed
/// update on a runtime at or above `minRuntime` starts the host and reports
/// the update waiting.
#[test]
fn a_failed_update_at_the_floor_starts_the_host_and_waits() {
    let folder = TempFolder::new();
    folder.pin(FLOOR);
    let distro = Distro::on(Some("0.1.0+aaaaaaaaaaaa"));
    let ending = update(&folder, &Fixture::new(vec![not_found()]), &distro);
    assert!(
        matches!(ending, RuntimeEnding::Waiting { .. }),
        "{ending:?}"
    );
    assert!(ending.starts_host());
    assert!(ending.update_waiting());
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: Retry runs the
/// update again, which downloads and installs.
#[test]
fn retry_downloads_and_installs() {
    let folder = TempFolder::new();
    folder.pin(FLOOR);
    let distro = Distro::on(Some("0.1.0+aaaaaaaaaaaa"));
    let fixture = Fixture::new(vec![not_found(), Ok(PART.to_vec())]);
    assert!(update(&folder, &fixture, &distro).update_waiting());
    let retried = update(&folder, &fixture, &distro);
    assert_eq!(
        retried,
        RuntimeEnding::Installed {
            version: PINNED.to_owned()
        }
    );
    assert_eq!(fixture.asked(), vec![URL.to_owned(), URL.to_owned()]);
    assert_eq!(distro.installed(), vec![PINNED.to_owned()]);
}

/// Requirements `distro-runtime` and
/// `studio.src-tauri.runtime-update-by-version`: a `status` that can't be
/// read doesn't say the runtime is below the floor, so the host starts and
/// the update waits (HAL-15147).
#[test]
fn an_unreadable_status_starts_the_host_and_waits() {
    let folder = TempFolder::new();
    folder.pin(FLOOR);
    let distro = Distro::on(None);
    *distro.status.lock().expect("the status") = Status::Unreadable;
    let ending = update(&folder, &Fixture::none(), &distro);
    assert!(
        matches!(ending, RuntimeEnding::Waiting { .. }),
        "{ending:?}"
    );
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: a `status`
/// that misses its first read is read again, and a distro that already has
/// the pinned runtime downloads nothing.
#[test]
fn a_slow_status_is_read_again_before_any_download() {
    let folder = TempFolder::new();
    folder.pin(FLOOR);
    let distro = Distro::on(Some(PINNED));
    *distro.first_reads.lock().expect("the reads") = vec![Status::Unreadable];
    assert_eq!(
        update(&folder, &Fixture::none(), &distro),
        RuntimeEnding::Current {
            version: PINNED.to_owned()
        }
    );
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: while `status`
/// can't be read, a cached copy is installed but nothing is downloaded.
#[test]
fn an_unreadable_status_installs_only_a_local_copy() {
    let folder = TempFolder::new();
    folder.pin(FLOOR);
    fs::create_dir_all(folder.parts()).expect("the parts folder");
    fs::write(
        cached_path(&folder.parts(), PartKind::Runtime, &pinned()),
        PART,
    )
    .expect("the cached part");
    let distro = Distro::on(None);
    *distro.status.lock().expect("the status") = Status::Unreadable;
    assert_eq!(
        update(&folder, &Fixture::none(), &distro),
        RuntimeEnding::Installed {
            version: PINNED.to_owned()
        }
    );
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: a pin that
/// can't be read, here a `minRuntime` that isn't text, keeps the host
/// stopped instead of dropping the floor, and fetches nothing.
#[test]
fn a_broken_pin_keeps_the_host_stopped() {
    let folder = TempFolder::new();
    let pin = format!(
        r#"{{"version":"{PINNED}","sha256":"{PART_SHA}","size":{},"url":"{URL}","minRuntime":5}}"#,
        PART.len()
    );
    fs::write(folder.app().join("halonic-runtime.json"), pin).expect("the pin");
    let ending = update(&folder, &Fixture::none(), &Distro::on(Some(PINNED)));
    assert!(matches!(ending, RuntimeEnding::Held { .. }), "{ending:?}");
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: a build with no
/// pin keeps the distro's runtime and fetches nothing.
#[test]
fn a_build_without_a_pin_fetches_nothing() {
    let folder = TempFolder::new();
    let distro = Distro::on(Some("0.0.9+bbbbbbbbbbbb"));
    assert_eq!(
        update(&folder, &Fixture::none(), &distro),
        RuntimeEnding::NoPin
    );
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: a CI build's
/// manifest has no `url`; its runtime beside the app installs without a
/// download.
#[test]
fn a_manifest_without_a_url_installs_the_runtime_beside_the_app() {
    let folder = TempFolder::new();
    let manifest = format!(
        r#"{{"version":"{PINNED}","sha256":"{PART_SHA}","size":{}}}"#,
        PART.len()
    );
    fs::write(folder.app().join("halonic-runtime.json"), manifest).expect("the manifest");
    fs::write(folder.app().join("halonic-runtime.tar.gz"), PART).expect("the archive");
    let distro = Distro::on(None);
    assert_eq!(
        update(&folder, &Fixture::none(), &distro),
        RuntimeEnding::Installed {
            version: PINNED.to_owned()
        }
    );
}

/// Requirement `studio.src-tauri.runtime-update-by-version`: versions are
/// compared by release, build data aside, and one that can't be compared
/// counts as below.
#[test]
fn versions_compare_by_release() {
    assert!(at_or_above("0.1.0+aaaaaaaaaaaa", Some("0.1.0")));
    assert!(at_or_above("0.10.0", Some("0.9.3")));
    assert!(at_or_above("anything", None));
    assert!(!at_or_above("0.0.9+bbbbbbbbbbbb", Some("0.1.0")));
    assert!(!at_or_above("0.2.0-rc.1", Some("0.2.0")));
    assert!(!at_or_above("nightly", Some("0.1.0")));
    assert!(!at_or_above("0.1", Some("0.1.0")));
}

fn pinned() -> PartPin {
    PartPin {
        version: PINNED.to_owned(),
        sha256: PART_SHA.to_owned(),
        size: PART.len() as u64,
        url: URL.to_owned(),
        min_runtime: Some(FLOOR.to_owned()),
    }
}
