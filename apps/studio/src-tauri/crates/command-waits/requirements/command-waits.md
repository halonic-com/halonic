# studio.src-tauri.crates.command-waits.command-waits

- Status: draft
- Since: unreleased
- Source: HAL-20522 (major finding 1 of the review of #6801, HAL-20489); the maintainer's conditions on HAL-21549

When a window notes that it has waited on a command for more than 5 seconds, the line for `shell.log` shall name the window's label and the command, as `window "messenger" has waited more than 5 s on engine_open`. When the window notes that the command answered, the line shall also say after how many milliseconds, as `engine_open answered window "messenger" after 12400 ms`. A note shall be refused as `invalid_command` unless its command name is 1 to 64 characters of `a` to `z`, `0` to `9`, `_`, `-`, `:` and `|`, and as `invalid_time` when its time is under 5000 ms or over 24 hours, so a line holds only the label, the name and the time, never an argument or a path. Past 30 notes from one window in a minute, further notes shall be refused as `too_many` until the minute is over, and the first of them shall be told apart so one line can say that notes were left out.

## Examples

- Given the Messenger's window has waited 5 s on `engine_open`,
  when it notes the wait,
  then the line is `window "messenger" has waited more than 5 s on engine_open`.
- Given that command answers after 12400 ms,
  when the window notes the answer,
  then the line is `engine_open answered window "messenger" after 12400 ms`.
- Given a note whose command name holds a `/` or a space,
  then it is refused as `invalid_command`.
- Given a note that a command answered after 1200 ms,
  then it is refused as `invalid_time`.
- Given a window that sent 30 notes in the last minute,
  when it sends two more,
  then both are refused as `too_many`, and only the first is marked as the first.
