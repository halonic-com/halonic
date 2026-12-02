//! macOS: one still with ScreenCaptureKit's `SCScreenshotManager`
//! (macOS 14 and later). CoreGraphics' own capture is obsolete from
//! macOS 15 on, where it may be refused or bring back the system's
//! recurring prompt (HAL-18817).
//!
//! ScreenCaptureKit answers on its own queue. `take` waits for the answer
//! on a channel, for at most `WAIT`, so a refusal that never answers
//! can't hang the shell's thread. A late answer only fails its send.

use std::ptr::NonNull;
use std::sync::mpsc::{SyncSender, sync_channel};
use std::time::Duration;

use block2::RcBlock;
use objc2::{AnyThread, available};
use objc2_core_foundation::{CFRetained, CGPoint, CGRect, CGSize};
use objc2_core_graphics::{
    CGBitmapContextCreate, CGColorSpace, CGContext, CGImage, CGImageAlphaInfo,
    CGImageByteOrderInfo, CGPreflightScreenCaptureAccess, CGRequestScreenCaptureAccess,
};
use objc2_foundation::{NSArray, NSError};
use objc2_screen_capture_kit::{
    SCContentFilter, SCDisplay, SCScreenshotManager, SCShareableContent, SCStreamConfiguration,
    SCWindow,
};

use crate::display::{DisplayFrame, part_size, source_box};
use crate::{Access, ScreenArea, Still, StillError, still_from_bgra_rows};

/// How long `take` waits for ScreenCaptureKit. A still takes well under a
/// second; this only stops a thread waiting for an answer that never comes.
const WAIT: Duration = Duration::from_secs(5);

/// What ScreenCaptureKit's answer comes back as: the image, and the size
/// in device pixels of the part of the window it holds.
type Taken = Result<(CFRetained<CGImage>, (u32, u32)), StillError>;

/// Whether Screen Recording is allowed for this app. Never shows a prompt.
pub(crate) fn access() -> Access {
    if CGPreflightScreenCaptureAccess() {
        Access::Granted
    } else {
        Access::NotGranted
    }
}

/// Asks macOS for Screen Recording. The first time it shows the system's
/// prompt; after that the person turns it on in System Settings.
pub(crate) fn request_access() -> Access {
    if CGRequestScreenCaptureAccess() {
        Access::Granted
    } else {
        Access::NotGranted
    }
}

/// Whether this macOS has `SCScreenshotManager`, which came in macOS 14:
/// calling it before that would be an unknown selector. Studio's bundle
/// keeps its lower minimum macOS, so the rest of Studio still runs there
/// and only the feedback shortcut shows its not-available window
/// (HAL-22290).
pub(crate) fn supported() -> bool {
    available!(macos = 14.0)
}

/// Reads `area` of the desktop, top row first. `lib.rs` checks that this
/// macOS is `supported` and Screen Recording first, so nothing here asks
/// for it.
pub(crate) fn take(area: &ScreenArea) -> Result<Still, StillError> {
    let (sender, receiver) = sync_channel::<Taken>(1);
    let wanted = *area;
    let on_content = RcBlock::new(
        move |content: *mut SCShareableContent, error: *mut NSError| {
            // SAFETY: ScreenCaptureKit hands each as a live object or null,
            // valid for this call; both are only used inside it.
            let (content, error) = unsafe { (content.as_ref(), error.as_ref()) };
            match content {
                Some(content) => capture_display(content, &wanted, sender.clone()),
                None => send(&sender, Err(refused("SCShareableContent", error))),
            }
        },
    );
    // SAFETY: the handler matches the selector's signature, and the system
    // copies the block, so it lives until it is called.
    unsafe { SCShareableContent::getShareableContentWithCompletionHandler(&on_content) };
    let (image, (width, height)) = receiver
        .recv_timeout(WAIT)
        .map_err(|_| failed("ScreenCaptureKit didn't answer"))??;
    still_from_image(&image, width, height)?
        .padded_to(area.width, area.height)
        .ok_or_else(|| failed("the display's part is larger than the window"))
}

/// Asks for a still of the part of `area` on the display that holds its
/// top-left corner, sized to that part's device pixels; the answer goes to
/// `sender`.
fn capture_display(content: &SCShareableContent, area: &ScreenArea, sender: SyncSender<Taken>) {
    // SAFETY: `content` is live for the handler's call, and this runs in it.
    let displays = unsafe { content.displays() }.to_vec();
    let frames: Vec<DisplayFrame> = displays.iter().map(|display| frame_of(display)).collect();
    let Some((index, source)) = source_box(area, &frames) else {
        send(&sender, Err(failed("no display holds the window")));
        return;
    };
    let Some(display) = displays.get(index) else {
        send(&sender, Err(failed("display list")));
        return;
    };
    let size = part_size(area, &source);
    let excluded = NSArray::<SCWindow>::new();
    // SAFETY: a new filter of one live display, excluding no window; the
    // configuration is new and only this call sets it.
    let (filter, configuration) = unsafe {
        let filter = SCContentFilter::initWithDisplay_excludingWindows(
            SCContentFilter::alloc(),
            display,
            &excluded,
        );
        let configuration = SCStreamConfiguration::new();
        configuration.setWidth(size.0 as usize);
        configuration.setHeight(size.1 as usize);
        configuration.setSourceRect(CGRect::new(
            CGPoint::new(source.x, source.y),
            CGSize::new(source.width, source.height),
        ));
        configuration.setShowsCursor(false);
        (filter, configuration)
    };
    let on_image = RcBlock::new(move |image: *mut CGImage, error: *mut NSError| {
        // SAFETY: the image and the error are each live or null, valid for
        // this call. Retaining the image keeps it after; dropping that
        // retain, here or after a failed send, releases it.
        let (image, error) = unsafe {
            (
                NonNull::new(image).map(|image| CFRetained::retain(image)),
                error.as_ref(),
            )
        };
        let taken = image
            .map(|image| (image, size))
            .ok_or_else(|| refused("SCScreenshotManager", error));
        send(&sender, taken);
    });
    // SAFETY: the filter and configuration are live, the handler matches
    // the selector's signature, and the system copies the block.
    unsafe {
        SCScreenshotManager::captureImageWithFilter_configuration_completionHandler(
            &filter,
            &configuration,
            Some(&on_image),
        );
    }
}

/// Hands the answer to `take`. After `WAIT`, `take` has stopped listening,
/// so the send fails and drops the answer, which releases its image: there
/// is nothing else to do with it.
fn send(sender: &SyncSender<Taken>, taken: Taken) {
    let _ = sender.try_send(taken);
}

/// A display's frame in points.
fn frame_of(display: &SCDisplay) -> DisplayFrame {
    // SAFETY: `display` is a live SCDisplay; this reads a property.
    let frame = unsafe { display.frame() };
    DisplayFrame {
        x: frame.origin.x,
        y: frame.origin.y,
        width: frame.size.width,
        height: frame.size.height,
    }
}

/// Draws `image` into BGRX rows of `width` × `height`, whatever format it
/// came in, and turns them into a still.
fn still_from_image(image: &CGImage, width: u32, height: u32) -> Result<Still, StillError> {
    let stride = width as usize * 4;
    let mut bytes = vec![0u8; stride * height as usize];
    let space =
        CGColorSpace::new_device_rgb().ok_or_else(|| failed("CGColorSpaceCreateDeviceRGB"))?;
    let info = CGImageAlphaInfo::NoneSkipFirst.0 | CGImageByteOrderInfo::Order32Little.0;
    // SAFETY: `bytes` holds `height` rows of `stride` bytes, 32 bits a
    // pixel as `info` asks, and outlives the context, which is dropped at
    // the end of this block before `bytes` is read.
    unsafe {
        let context = CGBitmapContextCreate(
            bytes.as_mut_ptr().cast(),
            width as usize,
            height as usize,
            8,
            stride,
            Some(&space),
            info,
        )
        .ok_or_else(|| failed("CGBitmapContextCreate"))?;
        let whole = CGRect::new(
            CGPoint::new(0.0, 0.0),
            CGSize::new(f64::from(width), f64::from(height)),
        );
        CGContext::draw_image(Some(&context), whole, Some(image));
    }
    still_from_bgra_rows(&bytes, width, height, stride).ok_or_else(|| failed("rows"))
}

fn refused(call: &str, error: Option<&NSError>) -> StillError {
    match error {
        Some(error) => StillError::Failed(format!("{call}: error {}", error.code())),
        None => failed(call),
    }
}

fn failed(call: &str) -> StillError {
    StillError::Failed(call.to_owned())
}
