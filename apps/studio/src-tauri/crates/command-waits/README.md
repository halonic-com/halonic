# halonic-command-waits

The lines `shell.log` gets when a window has waited on a shell command for more than a few seconds (HAL-20522). The installed app has no console, so without them a window stuck on "Starting Halonic" can't say which command it waits on. Plain Rust with no Tauri types.

Tauri has no place where the shell sees a command answer, so the page reports the wait: its IPC wrapper (`command-waits.ts` in `@halonicjs/studio-services`) calls the shell's `command_wait_note` command (`src/command_wait_note.rs`), and this crate decides what is written.

- `line` makes the line from the window's label, the command's name and, once it answered, how long it took. It refuses a name that isn't a command's name and a time under the limit or over a day, so no path, argument or free text reaches the log.
- `NoteCap` counts each window's notes in the running minute and refuses the ones past `NOTES_PER_MINUTE`, so a page can't fill the log.

Not here: the command and its state (`src/command_wait_note.rs`), and the page's timer.

The requirement in `requirements/` is a draft until the trace check reads `cargo test` results. Until then, each test's name starts with `command_waits_`.
