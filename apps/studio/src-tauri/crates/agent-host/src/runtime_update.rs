//! The runtime's update by version (HAL-20583, design 5; HAL-20594). When
//! the host starts in the distro, the app reads its own runtime pin, and
//! only when the distro's `current` runtime is another version does it find
//! the part ([`crate::parts::resolve_part`]: beside the app, then the cache,
//! then a download) and install it. Nothing comes from the update's
//! `latest.json`: the app that runs after the restart uses its own pin.
//!
//! The pin's `minRuntime` is a floor. When the update fails, the host starts
//! on the distro's runtime only when that is at or above the floor; below
//! it, or with none, the host stays stopped (fail closed). Either way the
//! sandbox shows the update as waiting, with Retry. A runtime rolled back
//! below the floor is held the same way.
//!
//! The WSL calls go through a [`DistroRuntime`], so the tests need no
//! distro.

use std::cmp::Ordering;
use std::path::{Path, PathBuf};
use std::time::Duration;

use crate::bundled_runtime::{BundledRuntime, bundled_runtime};
use crate::parts::{
    FetchBody, FetchError, PartError, PartFetch, PartKind, PartLocks, PartPin, read_pin,
    remove_installed, resolve_part,
};
use crate::wsl::WslError;

/// The distro's runtime as the updater shows it.
pub trait DistroRuntime {
    /// The version the updater's `status` names as `current`, `None` when
    /// the distro has none.
    ///
    /// # Errors
    ///
    /// When `status` couldn't be read.
    fn current(&self) -> Result<Option<String>, WslError>;

    /// Installs `runtime` with the updater's `install` step, which checks
    /// its SHA-256 again as root, and makes it `current`.
    ///
    /// # Errors
    ///
    /// When the install failed or was stopped.
    fn install(&self, runtime: &BundledRuntime) -> Result<(), WslError>;
}

/// Where the runtime's part is found or downloaded: the app's folder, the
/// profile's `parts/` folder, the download and the wait between retries.
pub struct PartSource<'a> {
    /// The app's folder, where the pin and, in a bundled build, the part are.
    pub app_folder: &'a Path,
    /// The profile's `parts/` folder.
    pub parts: &'a Path,
    /// The downloads running now.
    pub locks: &'a PartLocks,
    /// The download.
    pub fetch: &'a dyn PartFetch,
    /// The wait before a retry.
    pub wait: &'a dyn Fn(Duration),
}

/// How the start ended for the distro's runtime.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RuntimeEnding {
    /// This build pins no runtime, such as `tauri dev`: the distro keeps its
    /// own and the host starts.
    NoPin,
    /// The distro's `current` already is the pinned version; nothing was
    /// fetched.
    Current {
        /// The pinned version.
        version: String,
    },
    /// The pinned runtime was found or downloaded, then installed.
    Installed {
        /// The pinned version.
        version: String,
    },
    /// The update failed and the host starts on the distro's runtime, which
    /// is at or above the floor, or whose `status` couldn't be read
    /// (HAL-15147). The sandbox shows the update waiting.
    Waiting {
        /// Why, for the log.
        reason: String,
    },
    /// The distro's runtime is below the floor, or it has none, and the
    /// pinned one couldn't be installed: the host stays stopped and the
    /// sandbox shows the update waiting.
    Held {
        /// Why, for the log and the refusal.
        reason: String,
    },
}

impl RuntimeEnding {
    /// Whether the host may start in the distro.
    #[must_use]
    pub const fn starts_host(&self) -> bool {
        !matches!(self, Self::Held { .. })
    }

    /// Whether the sandbox shows "sandbox update waiting", with Retry.
    #[must_use]
    pub const fn update_waiting(&self) -> bool {
        matches!(self, Self::Waiting { .. } | Self::Held { .. })
    }
}

/// Makes the app's pinned runtime the distro's `current`, unless it already
/// is, and says whether the host may start. The pin is read from the app's
/// folder each time. A downloaded copy is deleted once the distro's
/// `current` is its version.
pub fn update_distro_runtime(source: &PartSource<'_>, distro: &dyn DistroRuntime) -> RuntimeEnding {
    let pin = match runtime_pin(source.app_folder) {
        Ok(Some(pin)) => pin,
        Ok(None) => return RuntimeEnding::NoPin,
        // A pin that can't be read has no floor to trust: hold the start,
        // as for a version that can't be compared.
        Err(reason) => {
            return RuntimeEnding::Held {
                reason: format!("the runtime pin can't be used: {reason}"),
            };
        }
    };
    let floor = pin.min_runtime.as_deref();
    // A slow WSL may miss the first read; a second one spares a download of
    // a runtime the distro may already have.
    let current = distro.current().or_else(|_| distro.current());
    if matches!(&current, Ok(Some(version)) if *version == pin.version) {
        forget(source.parts, &pin);
        return within_floor(
            &pin.version,
            floor,
            RuntimeEnding::Current {
                version: pin.version.clone(),
            },
        );
    }
    // Without an answer, the distro may already run this version, so only a
    // copy beside the app or in the cache is installed, never a download.
    let fetch: &dyn PartFetch = if current.is_err() {
        &LocalOnly
    } else {
        source.fetch
    };
    match install_pinned(source, fetch, distro, &pin) {
        Ok(()) => {
            forget(source.parts, &pin);
            within_floor(
                &pin.version,
                floor,
                RuntimeEnding::Installed {
                    version: pin.version.clone(),
                },
            )
        }
        Err(reason) => after_failure(distro, Some(&pin), &reason),
    }
}

/// The runtime's pin from the app's folder. A manifest without a `url`,
/// as the CI builds bundle, is a pin whose part can only be beside the app:
/// its empty URL is refused before anything is sent, and it has no floor.
/// Any other pin `read_pin` refuses is an error, so a broken pin never
/// drops the floor.
fn runtime_pin(app_folder: &Path) -> Result<Option<PartPin>, String> {
    let pin_error = match read_pin(app_folder, PartKind::Runtime) {
        Ok(pin) => return Ok(pin),
        Err(error) => describe(&error),
    };
    if !is_manifest_without_url(app_folder) {
        return Err(pin_error);
    }
    let bundled = bundled_runtime(app_folder).map_err(|_| pin_error)?;
    Ok(bundled.map(|bundled| PartPin {
        size: std::fs::metadata(&bundled.archive).map_or(0, |metadata| metadata.len()),
        version: bundled.version,
        sha256: bundled.sha256,
        url: String::new(),
        min_runtime: None,
    }))
}

/// Whether the runtime's file beside the app is JSON with no `url`, the
/// manifest a build without release assets ships.
fn is_manifest_without_url(app_folder: &Path) -> bool {
    std::fs::read_to_string(app_folder.join(PartKind::Runtime.pin_file()))
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .is_some_and(|manifest| manifest.is_object() && manifest.get("url").is_none())
}

/// The download while the distro's `status` can't be read: none.
struct LocalOnly;

impl PartFetch for LocalOnly {
    fn open(&self, _url: &str, _from: u64) -> Result<FetchBody, FetchError> {
        Err(FetchError::Refused(
            "the distro's status couldn't be read, so only a copy beside the app or in the cache is used".to_owned(),
        ))
    }
}

/// Finds the pinned part, downloading through `fetch` when needed, and
/// installs it.
fn install_pinned(
    source: &PartSource<'_>,
    fetch: &dyn PartFetch,
    distro: &dyn DistroRuntime,
    pin: &PartPin,
) -> Result<(), String> {
    let archive = resolve_part(
        source.app_folder,
        source.parts,
        PartKind::Runtime,
        pin,
        source.locks,
        fetch,
        source.wait,
    )
    .map_err(|error| describe(&error))?;
    let runtime = BundledRuntime {
        version: pin.version.clone(),
        sha256: pin.sha256.clone(),
        archive,
    };
    distro
        .install(&runtime)
        .map_err(|error| format!("the install failed: {error}"))
}

/// After a failed update: `status` is read again, since a stopped install
/// may still finish in the distro (HAL-15233). The host starts on a runtime
/// at or above the floor, or one whose `status` can't be read; otherwise it
/// stays stopped.
fn after_failure(distro: &dyn DistroRuntime, pin: Option<&PartPin>, reason: &str) -> RuntimeEnding {
    let wanted = pin.map_or("this build's", |pin| pin.version.as_str());
    let floor = pin.and_then(|pin| pin.min_runtime.as_deref());
    match distro.current() {
        Ok(Some(version)) if pin.is_some_and(|pin| pin.version == version) => within_floor(
            &version,
            floor,
            RuntimeEnding::Installed {
                version: version.clone(),
            },
        ),
        Ok(Some(version)) if at_or_above(&version, floor) => RuntimeEnding::Waiting {
            reason: format!("couldn't update to {wanted}, starting on {version}: {reason}"),
        },
        Ok(Some(version)) => RuntimeEnding::Held {
            reason: format!(
                "couldn't update to {wanted}, and {version} is below the lowest runtime this app starts on ({}): {reason}",
                floor.unwrap_or_default()
            ),
        },
        Ok(None) => RuntimeEnding::Held {
            reason: format!("couldn't install {wanted}, and the distro has no runtime: {reason}"),
        },
        Err(status) => RuntimeEnding::Waiting {
            reason: format!(
                "couldn't update to {wanted}, starting on the distro's, whose status couldn't be read ({status}): {reason}"
            ),
        },
    }
}

/// `ending`, unless `version` is below the floor: then the host stays
/// stopped, even on the runtime the app pins.
fn within_floor(version: &str, floor: Option<&str>, ending: RuntimeEnding) -> RuntimeEnding {
    if at_or_above(version, floor) {
        return ending;
    }
    RuntimeEnding::Held {
        reason: format!(
            "{version} is below the lowest runtime this app starts on ({})",
            floor.unwrap_or_default()
        ),
    }
}

/// Whether `version` is at or above `floor`; with no floor, any version is.
/// A version that can't be compared counts as below, so the host stays
/// stopped rather than start on a runtime it can't place.
#[must_use]
pub fn at_or_above(version: &str, floor: Option<&str>) -> bool {
    let Some(floor) = floor else {
        return true;
    };
    match (release_of(version), release_of(floor)) {
        (Some(version), Some(floor)) => version.cmp(&floor) != Ordering::Less,
        _ => false,
    }
}

/// A version's release, `<major>.<minor>.<patch>` and whether it has no
/// pre-release, so `0.2.0-rc.1` sorts below `0.2.0`. Build data after `+`
/// doesn't count: `0.1.1+0123456789ab` is `0.1.1`.
fn release_of(version: &str) -> Option<([u64; 3], bool)> {
    let without_build = version.split('+').next().unwrap_or_default();
    let (core, pre_release) = match without_build.split_once('-') {
        Some((core, _)) => (core, true),
        None => (without_build, false),
    };
    let mut numbers = [0_u64; 3];
    let mut parts = core.split('.');
    for number in &mut numbers {
        *number = parts.next()?.parse().ok()?;
    }
    if parts.next().is_some() {
        return None;
    }
    Some((numbers, !pre_release))
}

/// Deletes the downloaded copy once the distro's `current` is its version.
/// A copy that can't be deleted is logged; the next start tries again.
fn forget(parts: &Path, pin: &PartPin) {
    if let Err(error) = remove_installed(parts, PartKind::Runtime, pin) {
        halonic_shell_log::record(
            "wsl",
            format!("runtime: the downloaded copy couldn't be deleted: {error}"),
        );
    }
}

/// A part error in words, for the log and the page's refusal.
fn describe(error: &PartError) -> String {
    match error {
        PartError::Pin(reason) => reason.clone(),
        PartError::Disk(error) => format!("the parts folder: {error}"),
        PartError::Fetch(error) => format!("the download failed: {error}"),
        PartError::Mismatch => "the download isn't the pinned runtime".to_owned(),
    }
}

/// The profile's folder for the sandbox parts.
#[must_use]
pub fn parts_folder(profile: &Path) -> PathBuf {
    profile.join("parts")
}

#[cfg(test)]
#[path = "runtime_update_tests.rs"]
mod tests;
