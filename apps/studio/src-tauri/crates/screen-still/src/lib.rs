//! One still picture of one screen, for the feedback shortcut (HAL-18778).
//! The shell takes it when the person presses the shortcut, shows it under
//! the selection overlay, crops the box they draw and drops the rest. It
//! lives in memory only: nothing here writes a file.
//!
//! Turning the system's rows into RGBA and cropping are plain functions
//! that build and test anywhere; only reading the screen is per system.

#[cfg(any(target_os = "macos", test))]
mod display;
#[cfg(windows)]
mod gdi;
#[cfg(target_os = "macos")]
mod sck;
#[cfg(target_os = "linux")]
mod x11;
#[cfg(windows)]
use gdi::take as platform_take;
#[cfg(target_os = "macos")]
use sck::{
    access as platform_access, request_access as platform_request, supported as platform_supported,
    take as platform_take,
};
#[cfg(target_os = "linux")]
use x11::take as platform_take;

/// Any other system: no still yet.
#[cfg(not(any(windows, target_os = "linux", target_os = "macos")))]
fn platform_take(_area: &ScreenArea) -> Result<Still, StillError> {
    Err(StillError::Unavailable)
}

/// Only macOS asks the person before an app may read the screen.
#[cfg(not(target_os = "macos"))]
fn platform_access() -> Access {
    Access::Granted
}

#[cfg(not(target_os = "macos"))]
fn platform_request() -> Access {
    Access::Granted
}

/// Only macOS has versions without a way in; elsewhere the reader itself
/// refuses when it can't read, such as X11's on Wayland.
#[cfg(not(target_os = "macos"))]
fn platform_supported() -> bool {
    true
}

/// Whether this app may read the screen.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Access {
    Granted,
    NotGranted,
}

/// Whether this app may read the screen now. It never asks: on macOS it
/// reads the Screen Recording setting without the system's prompt, and
/// elsewhere reading is always allowed.
pub fn access() -> Access {
    platform_access()
}

/// Asks the system to let this app read the screen. On macOS that shows
/// the system's prompt the first time, so Studio calls it only from its
/// explainer's button, never on a key press. Elsewhere it is always granted.
pub fn request_access() -> Access {
    platform_request()
}

/// One screen as the shell's windows see it: its top-left corner on the
/// desktop and its size, in device pixels, and the scale of the screen it
/// is on. macOS places screens in points: a window's device pixels are its
/// points times that scale, which only the window knows.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ScreenArea {
    pub left: i32,
    pub top: i32,
    pub width: u32,
    pub height: u32,
    pub scale_factor: f64,
}

/// A picture in memory: rows of RGBA, top row first, four bytes a pixel.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Still {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

/// A box inside a still, in its pixels.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CropBox {
    pub left: u32,
    pub top: u32,
    pub width: u32,
    pub height: u32,
}

/// Why no still was taken.
#[derive(Debug, PartialEq, Eq)]
pub enum StillError {
    /// This system has no way in yet, such as Linux on Wayland or macOS
    /// before 14.
    Unavailable,
    /// The person hasn't allowed this app to read the screen (macOS'
    /// Screen Recording). Nothing was asked: Studio explains first.
    NoPermission,
    /// The system call failed; the text says which one.
    Failed(String),
}

impl std::fmt::Display for StillError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Unavailable => formatter.write_str("screen capture is not available here"),
            Self::NoPermission => formatter.write_str("screen capture is not allowed for this app"),
            Self::Failed(reason) => write!(formatter, "screen capture failed: {reason}"),
        }
    }
}

impl std::error::Error for StillError {}

/// Takes one still of `area`, or refuses with `Unavailable` where this
/// system has no way in, and with `NoPermission` when the app may not read
/// the screen. It never asks for that itself.
pub fn take(area: &ScreenArea) -> Result<Still, StillError> {
    take_when_allowed(area, platform_supported(), access, platform_take)
}

/// `capture` only on a system that has a way in and when `access` is
/// granted. Taking a still has no way to ask, so a key press can never
/// bring up the system's prompt. An unsupported system refuses before the
/// permission is read, so macOS before 14 shows the not-available window
/// rather than an explainer for a permission that couldn't help
/// (HAL-22290).
fn take_when_allowed(
    area: &ScreenArea,
    supported: bool,
    access: impl FnOnce() -> Access,
    capture: impl FnOnce(&ScreenArea) -> Result<Still, StillError>,
) -> Result<Still, StillError> {
    if !supported {
        return Err(StillError::Unavailable);
    }
    match access() {
        Access::Granted => capture(area),
        Access::NotGranted => Err(StillError::NoPermission),
    }
}

impl Still {
    /// The part of the still inside `crop`, or `None` when the box is
    /// empty or reaches outside the still.
    pub fn crop(&self, crop: CropBox) -> Option<Still> {
        let right = crop.left.checked_add(crop.width)?;
        let bottom = crop.top.checked_add(crop.height)?;
        if crop.width == 0 || crop.height == 0 || right > self.width || bottom > self.height {
            return None;
        }
        let row_bytes = crop.width as usize * 4;
        let mut rgba = Vec::with_capacity(row_bytes * crop.height as usize);
        for row in crop.top..bottom {
            let start = (row as usize * self.width as usize + crop.left as usize) * 4;
            rgba.extend_from_slice(self.rgba.get(start..start + row_bytes)?);
        }
        Some(Still {
            width: crop.width,
            height: crop.height,
            rgba,
        })
    }
}

impl Still {
    /// The still as the top-left part of a `width` × `height` one, the rest
    /// opaque black: a window cut at its display's edge keeps its size, so
    /// the page's pixels still match the still's. `None` when the still is
    /// larger than that.
    pub fn padded_to(&self, width: u32, height: u32) -> Option<Still> {
        if self.width > width || self.height > height {
            return None;
        }
        let mut rgba = [0, 0, 0, 0xff].repeat(width as usize * height as usize);
        let row_bytes = self.width as usize * 4;
        for row in 0..self.height as usize {
            let from = row * row_bytes;
            let to = row * width as usize * 4;
            rgba.get_mut(to..to + row_bytes)?
                .copy_from_slice(self.rgba.get(from..from + row_bytes)?);
        }
        Some(Still {
            width,
            height,
            rgba,
        })
    }
}

/// Rows of 32-bit BGRA or BGRX pixels, `stride` bytes apart, as a still:
/// the order Windows' GDI, X11 at depth 24 and macOS' bitmaps hand back. The fourth
/// byte is ignored, because a screen has nothing behind it, so every pixel
/// is opaque. `None` when `bytes` is too short for the size.
pub fn still_from_bgra_rows(bytes: &[u8], width: u32, height: u32, stride: usize) -> Option<Still> {
    let row_bytes = width as usize * 4;
    if stride < row_bytes {
        return None;
    }
    let mut rgba = Vec::with_capacity(row_bytes * height as usize);
    for row in 0..height as usize {
        let start = row * stride;
        let pixels = bytes.get(start..start + row_bytes)?;
        for [blue, green, red, _] in pixels.as_chunks::<4>().0 {
            rgba.extend_from_slice(&[*red, *green, *blue, 0xff]);
        }
    }
    Some(Still {
        width,
        height,
        rgba,
    })
}

#[cfg(test)]
mod tests;
