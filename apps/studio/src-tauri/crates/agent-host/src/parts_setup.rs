//! The parts the WSL setup needs (HAL-20593, design 4): the image it
//! imports and the runtime the shell installs once the distro is there, found
//! or downloaded by their pins before `--wsl-setup` starts, with progress.
//!
//! The image's SHA-256 goes to `--wsl-setup`, which checks the bytes it
//! imports against it. A build that ships the image beside the app without
//! its pin (the bundled build before PR 5) has the shell hash that file, so
//! the import is still checked against the bytes the shell found.

use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use super::{
    FetchBody, FetchError, PartError, PartFetch, PartKind, PartLocks, PartPin, file_sha256,
    read_pin, resolve_part,
};

/// Where the setup's parts are looked for and downloaded, and how.
pub struct SetupPlace<'a> {
    /// The app's folder, with the pins and, in a bundled build, the parts.
    pub beside: &'a Path,
    /// The profile's `parts/` folder.
    pub parts: &'a Path,
    /// One download per part at a time.
    pub locks: &'a PartLocks,
    /// The download: the shell's HTTP client, or a test's fixture.
    pub fetch: &'a dyn PartFetch,
    /// The wait between retries.
    pub wait: &'a dyn Fn(Duration),
}

/// How far a part's download has got: `received` of `size` bytes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PartProgress {
    /// The part downloading.
    pub kind: PartKind,
    /// The bytes it has, counting a resumed download's earlier ones.
    pub received: u64,
    /// The pinned size.
    pub size: u64,
}

/// What hears how the downloads go; the download's reader keeps a copy.
pub type Progress = Arc<dyn Fn(PartProgress) + Send + Sync>;

/// The image the setup imports.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SetupImage {
    /// Its file: beside the app, or in `parts/`.
    pub path: PathBuf,
    /// The SHA-256 `--wsl-setup` checks the imported bytes against.
    pub sha256: String,
    /// Its pin when the file is a download, which is deleted once the setup
    /// is done; `None` for the installer's own file, which stays.
    pub downloaded: Option<PartPin>,
}

/// Why the setup's parts couldn't be had.
#[derive(Debug)]
pub enum SetupPartsError {
    /// This build has neither the image nor its pin.
    ImageMissing,
    /// A part's pin, download or file failed.
    Part(PartKind, PartError),
}

/// Finds or downloads the image, then the runtime, telling `progress` how
/// each download goes, and answers the image to import. The runtime needs
/// nothing here when its archive is beside the app or this build has no
/// runtime pin; the start after the setup installs what it finds.
///
/// # Errors
///
/// [`SetupPartsError::ImageMissing`], or the part that failed and why.
pub fn setup_parts(
    place: &SetupPlace<'_>,
    progress: &Progress,
) -> Result<SetupImage, SetupPartsError> {
    let image = setup_image(place, progress)?;
    let runtime_beside = place.beside.join(PartKind::Runtime.bundled_file());
    if !runtime_beside.is_file() {
        let failed = |error| SetupPartsError::Part(PartKind::Runtime, error);
        if let Some(pin) = read_pin(place.beside, PartKind::Runtime).map_err(failed)? {
            resolve(place, PartKind::Runtime, &pin, progress).map_err(failed)?;
        }
    }
    Ok(image)
}

fn setup_image(place: &SetupPlace<'_>, progress: &Progress) -> Result<SetupImage, SetupPartsError> {
    let failed = |error| SetupPartsError::Part(PartKind::Image, error);
    let bundled = place.beside.join(PartKind::Image.bundled_file());
    let Some(pin) = read_pin(place.beside, PartKind::Image).map_err(failed)? else {
        if !bundled.is_file() {
            return Err(SetupPartsError::ImageMissing);
        }
        let sha256 = file_sha256(&bundled).map_err(|error| failed(PartError::Disk(error)))?;
        return Ok(SetupImage {
            path: bundled,
            sha256,
            downloaded: None,
        });
    };
    let path = resolve(place, PartKind::Image, &pin, progress).map_err(failed)?;
    let downloaded = (path != bundled).then(|| pin.clone());
    Ok(SetupImage {
        path,
        sha256: pin.sha256,
        downloaded,
    })
}

fn resolve(
    place: &SetupPlace<'_>,
    kind: PartKind,
    pin: &PartPin,
    progress: &Progress,
) -> Result<PathBuf, PartError> {
    let counted = Counted {
        inner: place.fetch,
        kind,
        size: pin.size,
        progress,
    };
    resolve_part(
        place.beside,
        place.parts,
        kind,
        pin,
        place.locks,
        &counted,
        place.wait,
    )
}

/// A download that tells `progress` each time bytes arrive.
struct Counted<'a> {
    inner: &'a dyn PartFetch,
    kind: PartKind,
    size: u64,
    progress: &'a Progress,
}

impl PartFetch for Counted<'_> {
    fn open(&self, url: &str, from: u64) -> Result<FetchBody, FetchError> {
        let body = self.inner.open(url, from)?;
        let first = PartProgress {
            kind: self.kind,
            received: body.start,
            size: self.size,
        };
        (self.progress)(first);
        Ok(FetchBody {
            start: body.start,
            reader: Box::new(Reporter {
                reader: body.reader,
                progress: first,
                report: Arc::clone(self.progress),
            }),
        })
    }
}

/// A download's body that counts what is read from it.
struct Reporter {
    reader: Box<dyn Read + Send>,
    progress: PartProgress,
    report: Progress,
}

impl Read for Reporter {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        let read = self.reader.read(buffer)?;
        if read > 0 {
            self.progress.received = self.progress.received.saturating_add(read as u64);
            (self.report)(self.progress);
        }
        Ok(read)
    }
}

#[cfg(test)]
#[path = "parts_setup_tests.rs"]
mod tests;
