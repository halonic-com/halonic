//! Requirement `studio.src-tauri.crates.screen-still.screen-still`.

use std::cell::Cell;

use super::display::{DisplayFrame, PointBox, part_size, source_box};
use super::{
    Access, CropBox, ScreenArea, Still, StillError, still_from_bgra_rows, take_when_allowed,
};

/// A 3 × 2 still whose every pixel names its own column and row.
fn numbered_still() -> Still {
    let mut rgba = Vec::new();
    for row in 0..2u8 {
        for column in 0..3u8 {
            rgba.extend_from_slice(&[column, row, 9, 0xff]);
        }
    }
    Still {
        width: 3,
        height: 2,
        rgba,
    }
}

#[test]
fn bgra_rows_become_opaque_rgba() {
    let bytes = [10, 20, 30, 0, 40, 50, 60, 7];
    let still = still_from_bgra_rows(&bytes, 2, 1, 8).expect("a still");
    assert_eq!(still.rgba, vec![30, 20, 10, 0xff, 60, 50, 40, 0xff]);
}

#[test]
fn padding_at_the_end_of_each_row_is_skipped() {
    let bytes = [1, 2, 3, 4, 0xee, 0xee, 5, 6, 7, 8, 0xee, 0xee];
    let still = still_from_bgra_rows(&bytes, 1, 2, 6).expect("a still");
    assert_eq!(still.rgba, vec![3, 2, 1, 0xff, 7, 6, 5, 0xff]);
}

#[test]
fn rows_too_short_for_the_size_are_refused() {
    assert_eq!(still_from_bgra_rows(&[0; 7], 2, 1, 8), None);
    assert_eq!(still_from_bgra_rows(&[0; 16], 2, 2, 4), None);
}

#[test]
fn a_crop_keeps_only_the_pixels_inside_the_box() {
    let crop = numbered_still()
        .crop(CropBox {
            left: 1,
            top: 1,
            width: 2,
            height: 1,
        })
        .expect("a crop");
    assert_eq!((crop.width, crop.height), (2, 1));
    assert_eq!(crop.rgba, vec![1, 1, 9, 0xff, 2, 1, 9, 0xff]);
}

#[test]
fn a_crop_of_the_whole_still_is_the_still() {
    let still = numbered_still();
    let whole = CropBox {
        left: 0,
        top: 0,
        width: 3,
        height: 2,
    };
    assert_eq!(still.crop(whole), Some(still));
}

#[test]
fn an_empty_box_or_one_reaching_outside_gives_no_crop() {
    let still = numbered_still();
    let boxes = [
        (0, 0, 0, 1),
        (0, 0, 1, 0),
        (2, 0, 2, 1),
        (0, 1, 1, 2),
        (u32::MAX, 0, 2, 1),
    ];
    for (left, top, width, height) in boxes {
        let crop = CropBox {
            left,
            top,
            width,
            height,
        };
        assert_eq!(still.crop(crop), None, "{crop:?}");
    }
}

/// A Retina laptop (1440 × 900 points, scale 2) and, to its right, a plain
/// monitor (1920 × 1080 points, scale 1).
fn two_displays() -> [DisplayFrame; 2] {
    [
        DisplayFrame {
            x: 0.0,
            y: 0.0,
            width: 1440.0,
            height: 900.0,
        },
        DisplayFrame {
            x: 1440.0,
            y: 0.0,
            width: 1920.0,
            height: 1080.0,
        },
    ]
}

fn area(left: i32, top: i32, width: u32, height: u32) -> ScreenArea {
    scaled_area(left, top, width, height, 1.0)
}

fn scaled_area(left: i32, top: i32, width: u32, height: u32, scale_factor: f64) -> ScreenArea {
    ScreenArea {
        left,
        top,
        width,
        height,
        scale_factor,
    }
}

#[test]
fn a_window_on_a_retina_display_is_found_in_its_points() {
    let found = source_box(&scaled_area(200, 100, 800, 600, 2.0), &two_displays());
    let expected = PointBox {
        x: 100.0,
        y: 50.0,
        width: 400.0,
        height: 300.0,
    };
    assert_eq!(found, Some((0, expected)));
}

#[test]
fn a_window_on_the_second_display_is_found_from_that_display_s_corner() {
    let found = source_box(&area(1540, 20, 300, 200), &two_displays());
    let expected = PointBox {
        x: 100.0,
        y: 20.0,
        width: 300.0,
        height: 200.0,
    };
    assert_eq!(found, Some((1, expected)));
}

/// A window on the Retina laptop at scale 2 whose right part reaches onto
/// the plain monitor: only the laptop's part is read, and the still keeps
/// the window's size with the rest black (HAL-18817).
#[test]
fn a_window_across_two_displays_is_cut_at_the_edge_of_the_one_holding_its_corner() {
    let window = scaled_area(2480, 200, 800, 400, 2.0);
    let found = source_box(&window, &two_displays());
    let expected = PointBox {
        x: 1240.0,
        y: 100.0,
        width: 200.0,
        height: 200.0,
    };
    assert_eq!(found, Some((0, expected)));
    assert_eq!(part_size(&window, &expected), (400, 400));
    let lower = source_box(&area(1500, 1000, 300, 200), &two_displays());
    let on_monitor = PointBox {
        x: 60.0,
        y: 1000.0,
        width: 300.0,
        height: 80.0,
    };
    assert_eq!(lower, Some((1, on_monitor)));
    assert_eq!(
        part_size(&area(1500, 1000, 300, 200), &on_monitor),
        (300, 80)
    );
}

#[test]
fn a_part_is_padded_to_the_window_s_size_with_opaque_black() {
    let padded = numbered_still().padded_to(4, 3).expect("it fits");
    assert_eq!((padded.width, padded.height), (4, 3));
    let pixel = |column: usize, row: usize| {
        let start = (row * 4 + column) * 4;
        padded.rgba[start..start + 4].to_vec()
    };
    assert_eq!(pixel(0, 0), numbered_still().rgba[0..4].to_vec());
    assert_eq!(pixel(2, 1), numbered_still().rgba[20..24].to_vec());
    assert_eq!(pixel(3, 0), vec![0, 0, 0, 0xff]);
    assert_eq!(pixel(0, 2), vec![0, 0, 0, 0xff]);
    assert_eq!(numbered_still().padded_to(2, 2), None);
}

#[test]
fn a_window_on_no_display_or_with_no_scale_finds_nothing() {
    assert_eq!(source_box(&area(-500, -500, 10, 10), &two_displays()), None);
    for scale_factor in [0.0, -1.0, f64::NAN] {
        let found = source_box(&scaled_area(0, 0, 10, 10, scale_factor), &two_displays());
        assert_eq!(found, None, "{scale_factor}");
    }
}

#[test]
fn without_access_take_refuses_and_never_reads_or_asks() {
    let captured = Cell::new(false);
    let taken = take_when_allowed(
        &area(0, 0, 1, 1),
        true,
        || Access::NotGranted,
        |_| {
            captured.set(true);
            Err(StillError::Unavailable)
        },
    );
    assert_eq!(taken, Err(StillError::NoPermission));
    assert!(!captured.get());
}

#[test]
fn with_access_take_reads_the_screen() {
    let still = Still {
        width: 1,
        height: 1,
        rgba: vec![1, 2, 3, 0xff],
    };
    let taken = take_when_allowed(
        &area(0, 0, 1, 1),
        true,
        || Access::Granted,
        |_| Ok(still.clone()),
    );
    assert_eq!(taken, Ok(still));
}

/// macOS before 14 has no `SCScreenshotManager` (HAL-22290). Whether or
/// not Screen Recording is allowed, a still is unavailable there, so the
/// shell shows its not-available window and never the explainer.
#[test]
fn where_the_system_has_no_way_in_take_is_unavailable_before_the_permission() {
    for allowed in [Access::Granted, Access::NotGranted] {
        let (read_access, captured) = (Cell::new(false), Cell::new(false));
        let taken = take_when_allowed(
            &area(0, 0, 1, 1),
            false,
            || {
                read_access.set(true);
                allowed
            },
            |_| {
                captured.set(true);
                Err(StillError::NoPermission)
            },
        );
        assert_eq!(taken, Err(StillError::Unavailable), "{allowed:?}");
        assert!(!read_access.get() && !captured.get(), "{allowed:?}");
    }
}

/// On a runner without Screen Recording, `take` refuses at once instead of
/// asking or hanging; with it, it reads the corner of the main display.
#[cfg(target_os = "macos")]
#[test]
fn on_macos_take_follows_the_screen_recording_setting() {
    let corner = area(0, 0, 64, 32);
    match super::access() {
        Access::NotGranted => assert_eq!(super::take(&corner), Err(StillError::NoPermission)),
        Access::Granted => {
            let still = super::take(&corner).expect("a still");
            assert_eq!(
                (still.width, still.height, still.rgba.len()),
                (64, 32, 64 * 32 * 4)
            );
        }
    }
}

#[cfg(not(target_os = "macos"))]
#[test]
fn elsewhere_reading_the_screen_needs_no_permission() {
    assert_eq!(super::access(), Access::Granted);
    assert_eq!(super::request_access(), Access::Granted);
}
