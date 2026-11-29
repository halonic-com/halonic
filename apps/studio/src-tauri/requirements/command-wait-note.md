# studio.src-tauri.command-wait-note

- Status: draft
- Since: unreleased
- Source: HAL-20522 (major finding 1 of the review of #6801, HAL-20489); the maintainer's choice and conditions on HAL-21549; the lines in `studio.src-tauri.crates.command-waits.command-waits`; the page's side in `services.command-wait-notes`

When a page calls `command_wait_note` with a command's name, the shell shall write one line to `shell.log` that names the calling window's label and that command: that the window has waited more than 5 seconds on it, or, when the call also gives the milliseconds the command took, that it answered after that long. The label shall come from the window that calls, never from the call's arguments. The shell shall refuse a name that isn't a command's as `invalid_command` and a time under 5000 ms or over 24 hours as `invalid_time`, and write nothing for either. Past 30 notes from one window in a minute it shall refuse further notes as `too_many`, and write one line saying that the rest are left out. The command shall not wait on the engine, the agent host or any lock they hold, so a stuck command can't hold the note back. Only Studio's, the Inbox's and the Messenger's windows shall be granted it, and never the Studio the computer serves.

## Examples

- Given the Messenger's window, whose page has waited 5 s on `engine_open`,
  when the page calls `command_wait_note` with `engine_open`,
  then `shell.log` holds `window "messenger" has waited more than 5 s on engine_open`.
- Given that `engine_open` then answers after 12400 ms,
  when the page calls `command_wait_note` with `engine_open` and 12400,
  then `shell.log` holds `engine_open answered window "messenger" after 12400 ms`.
- Given a page that calls it with the name `../secrets` or with 1200 ms,
  then the call is refused and `shell.log` gets no line.
- Given a window that noted 30 waits in the last minute,
  when it notes two more,
  then both are refused as `too_many` and `shell.log` gets one line saying the rest are left out.
- Given the Studio the computer serves,
  when it calls `command_wait_note`,
  then the call is refused as not allowed.
