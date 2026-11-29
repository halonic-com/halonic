# services.command-wait-notes

- Status: active
- Since: unreleased
- Source: HAL-20522 (major finding 1 of the review of #6801, HAL-20489); the maintainer's choice on HAL-21549; the shell's side in `studio.src-tauri.command-wait-note`

When a call a page makes through the shell's IPC has waited 5 seconds for its answer, the Studio shall tell the shell once, through `command_wait_note`, with the command's name and nothing else, so `shell.log` names the command the window waits on. When that call then answers or is refused, the Studio shall tell the shell once more, with the name and the whole milliseconds the call took. It shall tell the shell nothing about a call that answers within 5 seconds, about `command_wait_note` itself, or about a command whose name isn't 1 to 64 characters of `a` to `z`, `0` to `9`, `_`, `-`, `:` and `|`. It shall never send a call's arguments. The call's own answer or refusal shall reach the caller unchanged, and a note the shell refuses shall go to the console as a warning.

## Examples

- Given a page whose `engine_open` call has waited 5 s,
  then the shell receives `command_wait_note` with `engine_open`, once.
- Given that call answers after 12.4 s,
  then the shell receives `command_wait_note` with `engine_open` and 12400, and the caller gets the answer.
- Given a call that answers after 4.9 s,
  then the shell receives no note.
- Given a call that is refused after 8 s,
  then the shell receives the two notes and the caller gets the refusal.
