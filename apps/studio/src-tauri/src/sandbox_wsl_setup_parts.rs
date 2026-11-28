//! The parts **Set up the sandbox** downloads before the setup starts
//! (HAL-20593, plan HAL-20583 design 4): the WSL image and the runtime, by
//! their pins beside the app, with their progress on the page's channel.
//! A part that can't be had answers `download_failed`, which the page shows
//! with **Try again**; offline is one such failure.

use std::sync::Mutex;

use halonic_agent_host::parts::{FetchError, PartError, PartKind, PartProgress, SetupPartsError};
use serde::Serialize;

use super::WslSetupAnswer;

/// One step of a part's download, as the page's channel gets it.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
pub struct PartDownload {
    /// `image` or `runtime`.
    pub part: &'static str,
    /// The bytes it has, of `size`.
    pub received: u64,
    /// The part's pinned size.
    pub size: u64,
}

/// The page's name for a part.
const fn part_name(kind: PartKind) -> &'static str {
    match kind {
        PartKind::Image => "image",
        PartKind::Runtime => "runtime",
    }
}

/// The answer for parts that couldn't be had: no image in this build, or
/// the part that failed and why, for **Copy details**.
pub(super) fn answer_for(error: SetupPartsError) -> WslSetupAnswer {
    match error {
        SetupPartsError::ImageMissing => WslSetupAnswer::ImageMissing,
        SetupPartsError::Part(kind, error) => WslSetupAnswer::DownloadFailed {
            part: part_name(kind).to_owned(),
            details: describe(&error),
        },
    }
}

fn describe(error: &PartError) -> String {
    match error {
        PartError::Pin(reason) => reason.clone(),
        PartError::Disk(error) => format!("the parts folder: {error}"),
        PartError::Fetch(FetchError::Refused(reason)) => {
            format!("the download was refused: {reason}")
        }
        PartError::Fetch(error) => format!("the download failed: {error}"),
        PartError::Mismatch => {
            "the downloaded bytes aren't the pinned part; they were deleted".to_owned()
        }
    }
}

/// The steps worth sending: each new MiB of a part, and its last byte. A
/// download reads in small chunks; one message per chunk would flood the page.
#[derive(Default)]
pub(super) struct Throttle {
    last: Mutex<Option<(PartKind, u64)>>,
}

/// One MiB, the step the page's progress moves by.
const STEP: u64 = 1024 * 1024;

impl Throttle {
    /// The message for `progress`, or `None` when it adds nothing the page
    /// shows.
    pub(super) fn pass(&self, progress: PartProgress) -> Option<PartDownload> {
        let mut last = self
            .last
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let step = progress.received / STEP;
        let same_step = *last == Some((progress.kind, step));
        if same_step && progress.received != progress.size {
            return None;
        }
        *last = Some((progress.kind, step));
        Some(PartDownload {
            part: part_name(progress.kind),
            received: progress.received,
            size: progress.size,
        })
    }
}

/// Finds or downloads the setup's parts on Windows, with the app's HTTP
/// client, telling `channel` how it goes; the answer for the page when a
/// part can't be had.
#[cfg(windows)]
pub(super) fn prepare<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    beside: &std::path::Path,
    parts: &std::path::Path,
    locks: &halonic_agent_host::parts::PartLocks,
    channel: Option<tauri::ipc::Channel<PartDownload>>,
) -> Result<halonic_agent_host::parts::SetupImage, WslSetupAnswer> {
    use std::sync::Arc;

    use halonic_agent_host::parts::{Progress, SetupPlace, setup_parts};

    let downloader = crate::parts_download::PartDownloader::for_app(app);
    let throttle = Throttle::default();
    let progress: Progress = Arc::new(move |step: PartProgress| {
        let (Some(channel), Some(message)) = (&channel, throttle.pass(step)) else {
            return;
        };
        // A page that went away while the download ran doesn't stop it: the
        // setup still runs, and Settings shows how it ended when it reopens.
        if let Err(error) = channel.send(message) {
            halonic_shell_log::record("wsl", format!("setup progress not sent: {error}"));
        }
    });
    let place = SetupPlace {
        beside,
        parts,
        locks,
        fetch: &downloader,
        wait: &std::thread::sleep,
    };
    setup_parts(&place, &progress).map_err(answer_for)
}

#[cfg(test)]
#[path = "sandbox_wsl_setup_parts_tests.rs"]
mod tests;
