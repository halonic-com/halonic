//! The `command_wait_note` command (HAL-20522): a page notes that it has
//! waited on a shell command for more than 5 seconds, and later that the
//! command answered, and the shell writes that to `shell.log` with the
//! window's label. The installed app has no console, so this is how a
//! window stuck on "Starting Halonic" names the command it waits on.
//!
//! The page reports because Tauri has no place where the shell sees a
//! command answer. It is trusted with little: the label comes from the
//! window that calls, the name must be a command's and the time a whole
//! number of milliseconds between the limit and a day
//! (`halonic-command-waits`), and a window may send 30 notes a minute. So a
//! line holds a label, a name and a time, never an argument or a path.
//!
//! The command is async and takes only its own lock, for the count, so a
//! stuck command or a lock the engine holds can't hold the note back. A
//! sync command that blocks the main thread can still hold all IPC: a
//! window that hangs with no note in the log points there.
//!
//! Studio's and the focused apps' windows are granted it
//! (capabilities/desktop-command-wait-note.json).

use std::sync::{Mutex, PoisonError};
use std::time::Instant;

use halonic_command_waits::{NoteCap, Refusal, left_out_line, line};
use tauri::{Manager, Runtime, WebviewWindow};

/// Where the lines come from in `shell.log`.
const SOURCE: &str = "commands";

/// How many notes each window sent in its running minute.
#[derive(Default)]
pub struct WaitNotes(Mutex<NoteCap>);

/// Notes that the calling window has waited more than 5 seconds on
/// `command`, or, with `answered_after_ms`, that it answered after that
/// long.
#[tauri::command]
pub async fn command_wait_note<R: Runtime>(
    window: WebviewWindow<R>,
    command: String,
    answered_after_ms: Option<u64>,
) -> Result<(), &'static str> {
    let app = window.app_handle();
    // Kept in the shell's state from the first note on; `manage` leaves a
    // count that is already there alone.
    app.manage(WaitNotes::default());
    note(
        &app.state::<WaitNotes>(),
        window.label(),
        &command,
        answered_after_ms,
        Instant::now(),
        |line| halonic_shell_log::record(SOURCE, line),
    )
}

/// Writes the note's line with `write`, unless the note is refused. The
/// first note past the cap writes that the rest are left out.
fn note(
    notes: &WaitNotes,
    window: &str,
    command: &str,
    answered_after_ms: Option<u64>,
    now: Instant,
    write: impl FnOnce(String),
) -> Result<(), &'static str> {
    let line = line(window, command, answered_after_ms).map_err(Refusal::kind)?;
    let counted = notes
        .0
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .count(window, now);
    match counted {
        Ok(()) => {
            write(line);
            Ok(())
        }
        Err(refusal) => {
            if refusal == (Refusal::TooMany { first: true }) {
                write(left_out_line(window));
            }
            Err(refusal.kind())
        }
    }
}

#[cfg(test)]
#[path = "command_wait_note_tests.rs"]
mod tests;
