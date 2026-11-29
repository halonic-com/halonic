//! The lines `shell.log` gets when a window has waited on a shell command
//! for more than a few seconds (HAL-20522). The installed app has no
//! console, so without them a window stuck on its start can't say which
//! command it waits on.
//!
//! Tauri has no place where the shell sees a command answer, so the page
//! reports the wait and this crate decides what is written. The page is
//! not trusted with the log: a note holds a command's name and a time, both
//! checked here, and the window's label comes from the shell.
//!
//! - [`line`] makes the line, or refuses the note.
//! - [`NoteCap`] keeps a window from sending more than
//!   [`NOTES_PER_MINUTE`].

use std::collections::HashMap;
use std::time::{Duration, Instant};

/// How long a window waits on a command before it notes the wait. The page
/// keeps the same limit (`commandWaitLimitMs`).
pub const LIMIT_MS: u64 = 5_000;

/// The longest wait a note may tell of: 24 hours.
pub const MAX_WAIT_MS: u64 = 24 * 60 * 60 * 1_000;

/// The longest command name a note may hold. The shell's own are far
/// shorter; a plugin's is `plugin:<name>|<command>`.
pub const MAX_NAME_LENGTH: usize = 64;

/// How many notes one window may send in a minute. A start that hangs
/// waits on a handful of commands; this is room for that, not for a loop.
pub const NOTES_PER_MINUTE: u32 = 30;

/// The length of the time [`NOTES_PER_MINUTE`] is counted over.
const MINUTE: Duration = Duration::from_secs(60);

/// Why a note wrote nothing.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refusal {
    /// The command name isn't one a command can have.
    InvalidCommand,
    /// The time is under [`LIMIT_MS`] or over [`MAX_WAIT_MS`].
    InvalidTime,
    /// The window is past [`NOTES_PER_MINUTE`]. `first` is true for the
    /// first note refused in the minute, so one line can say so.
    TooMany {
        /// Whether this is the first note refused in the minute.
        first: bool,
    },
}

impl Refusal {
    /// The fixed word the page gets.
    pub fn kind(self) -> &'static str {
        match self {
            Self::InvalidCommand => "invalid_command",
            Self::InvalidTime => "invalid_time",
            Self::TooMany { .. } => "too_many",
        }
    }
}

/// The line for a note from the window labelled `window`: that it has
/// waited more than the limit on `command`, or, with `answered_after_ms`,
/// that the command answered after that long.
///
/// # Errors
///
/// When `command` isn't a command's name, or the time is under the limit
/// or over a day. Nothing of a refused note reaches the line.
pub fn line(
    window: &str,
    command: &str,
    answered_after_ms: Option<u64>,
) -> Result<String, Refusal> {
    if !is_command_name(command) {
        return Err(Refusal::InvalidCommand);
    }
    match answered_after_ms {
        None => Ok(format!(
            "window \"{window}\" has waited more than {} s on {command}",
            LIMIT_MS / 1_000
        )),
        Some(took) if (LIMIT_MS..=MAX_WAIT_MS).contains(&took) => Ok(format!(
            "{command} answered window \"{window}\" after {took} ms"
        )),
        Some(_) => Err(Refusal::InvalidTime),
    }
}

/// The line that says a window's further notes are left out this minute.
pub fn left_out_line(window: &str) -> String {
    format!(
        "window \"{window}\" noted more than {NOTES_PER_MINUTE} waits in a minute; the rest are left out"
    )
}

/// Whether `name` could be a command's name: the shell's own, such as
/// `engine_open`, or a plugin's, such as `plugin:feedback|start`. No path,
/// space or other text passes.
pub fn is_command_name(name: &str) -> bool {
    (1..=MAX_NAME_LENGTH).contains(&name.len())
        && name.bytes().all(|byte| {
            byte.is_ascii_lowercase() || byte.is_ascii_digit() || b"_-:|".contains(&byte)
        })
}

/// One window's notes in its running minute.
#[derive(Debug)]
struct Minute {
    began: Instant,
    notes: u32,
}

/// How many notes each window has sent in its running minute.
#[derive(Debug, Default)]
pub struct NoteCap {
    windows: HashMap<String, Minute>,
}

impl NoteCap {
    /// Counts a note from `window` at `now`.
    ///
    /// # Errors
    ///
    /// [`Refusal::TooMany`] when the window already sent
    /// [`NOTES_PER_MINUTE`] in the minute that runs.
    pub fn count(&mut self, window: &str, now: Instant) -> Result<(), Refusal> {
        let minute = self.windows.entry(window.to_owned()).or_insert(Minute {
            began: now,
            notes: 0,
        });
        if now.saturating_duration_since(minute.began) >= MINUTE {
            minute.began = now;
            minute.notes = 0;
        }
        minute.notes = minute.notes.saturating_add(1);
        if minute.notes <= NOTES_PER_MINUTE {
            return Ok(());
        }
        Err(Refusal::TooMany {
            first: minute.notes == NOTES_PER_MINUTE + 1,
        })
    }
}

#[cfg(test)]
#[path = "lib_tests.rs"]
mod tests;
