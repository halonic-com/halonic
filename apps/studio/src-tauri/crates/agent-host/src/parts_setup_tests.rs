//! The WSL setup's parts against an in-process fixture download.
//! Requirement `studio.src-tauri.sandbox-wsl-setup-command`.

use std::collections::HashMap;
use std::ffi::OsStr;
use std::fs;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use sha2::{Digest, Sha256};

use super::{PartProgress, Progress, SetupImage, SetupPartsError, SetupPlace, setup_parts};
use crate::parts::{FetchBody, FetchError, PartError, PartFetch, PartKind, PartLocks};
use crate::wsl_setup_command;

const IMAGE: &[u8] = b"an acme image, packed\n";
const RUNTIME: &[u8] = b"an acme runtime archive\n";
const IMAGE_URL: &str =
    "https://github.com/halonic-com/halonic/releases/download/v0.1.2/halonic-wsl-7.tar.gz";
const RUNTIME_URL: &str =
    "https://github.com/halonic-com/halonic/releases/download/v0.1.2/halonic-runtime-0.1.2.tar.gz";

static NEXT_FOLDER: AtomicU32 = AtomicU32::new(0);

/// A folder in the system's temporary folder, removed when the test ends.
struct TempFolder(PathBuf);

impl TempFolder {
    fn new() -> Self {
        let number = NEXT_FOLDER.fetch_add(1, Ordering::Relaxed);
        let name = format!("halonic-setup-parts-{}-{number}", std::process::id());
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
}

impl Drop for TempFolder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// Writes `kind`'s pin beside the app, as a build with `-PinParts` ships it.
fn write_pin(app: &Path, kind: PartKind, version: &str, bytes: &[u8], url: &str) {
    let pin = serde_json::json!({
        "version": version,
        "sha256": sha256(bytes),
        "size": bytes.len(),
        "url": url,
    });
    fs::write(app.join(kind.pin_file()), pin.to_string()).expect("the pin");
}

/// Both pins and no parts beside the app: the build PR 5 ships.
fn pinned_app() -> TempFolder {
    let folder = TempFolder::new();
    write_pin(&folder.app(), PartKind::Image, "7", IMAGE, IMAGE_URL);
    write_pin(
        &folder.app(),
        PartKind::Runtime,
        "0.1.2+0123456789ab",
        RUNTIME,
        RUNTIME_URL,
    );
    folder
}

/// The release's assets by URL, or no connection at all.
enum Fixture {
    Release(HashMap<&'static str, &'static [u8]>, Mutex<Vec<String>>),
    Offline(Mutex<u32>),
}

impl Fixture {
    fn release() -> Self {
        let assets = HashMap::from([(IMAGE_URL, IMAGE), (RUNTIME_URL, RUNTIME)]);
        Self::Release(assets, Mutex::default())
    }

    fn asked(&self) -> Vec<String> {
        match self {
            Self::Release(_, asked) => asked.lock().expect("the record").clone(),
            Self::Offline(_) => Vec::new(),
        }
    }
}

impl PartFetch for Fixture {
    fn open(&self, url: &str, from: u64) -> Result<FetchBody, FetchError> {
        match self {
            Self::Release(assets, asked) => {
                asked.lock().expect("the record").push(url.to_owned());
                let body = assets.get(url).expect("an asset of the release");
                let start = usize::try_from(from).expect("a small offset");
                Ok(FetchBody {
                    start: from,
                    reader: Box::new(Cursor::new(body[start..].to_vec())),
                })
            }
            Self::Offline(tries) => {
                *tries.lock().expect("the count") += 1;
                Err(FetchError::Network("no route to host".to_owned()))
            }
        }
    }
}

/// Runs [`setup_parts`] and answers what it gave and the progress it told.
fn run(
    folder: &TempFolder,
    fetch: &dyn PartFetch,
) -> (Result<SetupImage, SetupPartsError>, Vec<PartProgress>) {
    let heard = Arc::new(Mutex::new(Vec::new()));
    let sink = Arc::clone(&heard);
    let progress: Progress =
        Arc::new(move |step: PartProgress| sink.lock().expect("the steps").push(step));
    let (app, parts) = (folder.app(), folder.parts());
    let place = SetupPlace {
        beside: &app,
        parts: &parts,
        locks: &PartLocks::default(),
        fetch,
        wait: &|_: Duration| {},
    };
    let answer = setup_parts(&place, &progress);
    let steps = heard.lock().expect("the steps").clone();
    (answer, steps)
}

#[test]
fn sandbox_wsl_setup_command_downloads_both_parts_then_runs_the_setup_with_the_image_and_its_sha256()
 {
    let folder = pinned_app();
    let fixture = Fixture::release();

    let (answer, steps) = run(&folder, &fixture);

    let image = answer.expect("both parts");
    let cached_image = folder
        .parts()
        .join(format!("halonic-wsl-{}.tar.gz", sha256(IMAGE)));
    let cached_runtime = folder
        .parts()
        .join(format!("halonic-runtime-{}.tar.gz", sha256(RUNTIME)));
    assert_eq!(fixture.asked(), [IMAGE_URL, RUNTIME_URL]);
    assert_eq!(image.path, cached_image);
    assert_eq!(image.sha256, sha256(IMAGE));
    assert!(image.downloaded.is_some(), "a download is deleted after");
    assert_eq!(fs::read(&cached_runtime).expect("the runtime"), RUNTIME);
    for (kind, size) in [
        (PartKind::Image, IMAGE.len()),
        (PartKind::Runtime, RUNTIME.len()),
    ] {
        let last = steps.iter().rev().find(|step| step.kind == kind);
        assert_eq!(
            last.map(|step| (step.received, step.size)),
            Some((size as u64, size as u64))
        );
    }

    let command = wsl_setup_command(
        Path::new("app/halonic-agent-host.exe"),
        Path::new("profile"),
        &image.path,
        &image.sha256,
        "\"app/Halonic.exe\"",
    );
    let arguments: Vec<&OsStr> = command.get_args().collect();
    let after = |flag: &str| {
        let at = arguments.iter().position(|argument| *argument == flag);
        at.and_then(|at| arguments.get(at + 1)).copied()
    };
    assert_eq!(after("--wsl-image"), Some(cached_image.as_os_str()));
    let expected_sha = sha256(IMAGE);
    assert_eq!(
        after("--wsl-image-sha256"),
        Some(OsStr::new(expected_sha.as_str()))
    );
}

#[test]
fn sandbox_wsl_setup_command_fails_on_the_image_when_offline_after_its_retries() {
    let folder = pinned_app();
    let fixture = Fixture::Offline(Mutex::new(0));

    let (answer, _) = run(&folder, &fixture);

    assert!(
        matches!(
            answer,
            Err(SetupPartsError::Part(
                PartKind::Image,
                PartError::Fetch(FetchError::Network(_))
            ))
        ),
        "{answer:?}"
    );
    if let Fixture::Offline(tries) = &fixture {
        // One try and 3 retries, all for the image: the runtime never starts.
        assert_eq!(*tries.lock().expect("the count"), 4);
    }
}

#[test]
fn sandbox_wsl_setup_command_uses_the_parts_beside_the_app_without_a_connection() {
    let folder = pinned_app();
    fs::write(folder.app().join("halonic-wsl.tar.gz"), IMAGE).expect("the image");
    fs::write(folder.app().join("halonic-runtime.tar.gz"), RUNTIME).expect("the runtime");
    let fixture = Fixture::Offline(Mutex::new(0));

    let (answer, steps) = run(&folder, &fixture);

    let image = answer.expect("the bundled image");
    assert_eq!(image.path, folder.app().join("halonic-wsl.tar.gz"));
    assert_eq!(image.sha256, sha256(IMAGE));
    assert_eq!(image.downloaded, None, "the installer's file stays");
    assert!(steps.is_empty());
}

#[test]
fn sandbox_wsl_setup_command_hashes_a_bundled_image_that_has_no_pin() {
    let folder = TempFolder::new();
    fs::write(folder.app().join("halonic-wsl.tar.gz"), IMAGE).expect("the image");
    let fixture = Fixture::Offline(Mutex::new(0));

    let (answer, _) = run(&folder, &fixture);

    let image = answer.expect("the bundled image");
    assert_eq!(image.sha256, sha256(IMAGE));
    assert_eq!(image.downloaded, None);
}

#[test]
fn sandbox_wsl_setup_command_answers_image_missing_with_neither_image_nor_pin() {
    let folder = TempFolder::new();
    let fixture = Fixture::Offline(Mutex::new(0));

    let (answer, _) = run(&folder, &fixture);

    assert!(
        matches!(answer, Err(SetupPartsError::ImageMissing)),
        "{answer:?}"
    );
}
