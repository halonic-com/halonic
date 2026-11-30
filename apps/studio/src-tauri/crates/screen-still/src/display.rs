//! Which macOS display an area is on, and where on it. Tauri gives the
//! window's area in device pixels: its points times its screen's scale.
//! ScreenCaptureKit wants the display and a box on it in points. Plain
//! arithmetic, so it is tested on every system.

use crate::ScreenArea;

/// One display on the desktop: its frame in points, top-left origin, as
/// `SCDisplay.frame` gives it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct DisplayFrame {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// A box on one display, in points from its top-left corner.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct PointBox {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// The index of the display whose frame holds `area`'s top-left corner,
/// with `area` as a box on that display, or `None` when no display holds
/// it or the scale is not a size.
pub(crate) fn source_box(
    area: &ScreenArea,
    displays: &[DisplayFrame],
) -> Option<(usize, PointBox)> {
    let scale = area.scale_factor;
    if !(scale.is_finite() && scale > 0.0) {
        return None;
    }
    let left = f64::from(area.left) / scale;
    let top = f64::from(area.top) / scale;
    displays.iter().enumerate().find_map(|(index, display)| {
        let inside = left >= display.x
            && left < display.x + display.width
            && top >= display.y
            && top < display.y + display.height;
        inside.then(|| {
            let source = PointBox {
                x: left - display.x,
                y: top - display.y,
                width: f64::from(area.width) / scale,
                height: f64::from(area.height) / scale,
            };
            (index, source)
        })
    })
}
