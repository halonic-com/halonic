# studio-click-test.quick-ask-offline

- Status: active
- Since: unreleased
- Source: Nora's review of #7081 (HAL-19522) and the look check on #7109 (HAL-21545): `quick-ask.offline` is something a user sees, so a click step checks it in the running app (HAL-21526)

When quick ask's look step has run, the click test shall start Halonic again with `--app ask` and switch to the window labelled `ask`, failing as `NO_WINDOW` when none shows. In it, the step shall send the page the focus event it gets when its window comes to the front, which WebDriver can't do, wait up to 30 s for the agent chip, and fail as `NO_BOX` when the box's text box doesn't show. The step shall then type a question, press Enter and wait up to 30 s for "You can close this", failing as `NOT_ASKED` when it doesn't show. The step shall then make the test Paperclip unreachable and wait up to 150 s for the lost-connection line, failing as `NO_LOST_LINE` when it doesn't show or names no Paperclip source, and as `LOST_LINE_NOT_ALONE` when "You can close this" still shows with it. It shall wait up to 30 s for the hint row to say "{source} is offline", for the source the lost line names, with an amber dot (`bg-attention-fill`), failing as `NO_OFFLINE_HINT`, with the box's last words, when it doesn't, and shall fail as `NO_LOST_DOT` when the lost line has no such dot. The step shall press Tab, failing as `NO_PICKER` when no picker shows, and fail as `NO_PICKER_OFFLINE` when the seeded agent's row doesn't say "Offline" with an amber dot, and as `OFFLINE_WORD_NOT_MUTED` when the word's colour differs from the picker's group label, which the picker draws muted; Esc then closes the picker. Whatever happened, the step shall make the test Paperclip reachable again, and then wait up to 150 s for "You can close this" in place of the lost line, failing as `LOST_LINE_STAYED` when the lost line stays. It shall then press Esc, so the box hides, and go back to Studio's window.

## Examples

- Given the box showing the lost line alone with Paperclip gone, the hint row and the picker saying offline with amber dots, and "You can close this" back once Paperclip is,
  then the step passes, having typed the question, pressed Enter, Tab, Esc and Esc, and made Paperclip unreachable and reachable again.
- Given "You can close this" still under the lost line,
  then the step fails as `LOST_LINE_NOT_ALONE`, and Paperclip is reachable again.
- Given the working line staying with Paperclip gone,
  then the step fails as `NO_LOST_LINE`, and Paperclip is reachable again.
- Given the picker's "Offline" drawn in amber text while its group label is muted,
  then the step fails as `OFFLINE_WORD_NOT_MUTED`, naming both colours.
- Given the lost line naming a source other than Paperclip,
  then the step fails as `NO_LOST_LINE`, and Paperclip is reachable again.
- Given the hint row without "{source} is offline", or without its amber dot,
  then the step fails as `NO_OFFLINE_HINT`, with the box's last words.
- Given the hint row saying "{source} is offline" 20 s after the lost line shows,
  then the step waits for it and passes.
- Given the hint row saying "{source} is offline" only 40 s after the lost line shows,
  then the step fails as `NO_OFFLINE_HINT`, and Paperclip is reachable again.
- Given the lost line without its amber dot,
  then the step fails as `NO_LOST_DOT`.
- Given Tab opening no picker,
  then the step fails as `NO_PICKER`.
- Given the picker's "Offline" without its amber dot,
  then the step fails as `NO_PICKER_OFFLINE`.
- Given the seeded agent's picker row saying what it does instead of "Offline",
  then the step fails as `NO_PICKER_OFFLINE`.
- Given the lost line staying with Paperclip back,
  then the step fails as `LOST_LINE_STAYED`.
- Given the question never showing "You can close this",
  then the step fails as `NOT_ASKED` without making Paperclip unreachable.
- Given the ask window staying blank after the focus event,
  then the step fails as `NO_BOX`, typing nothing and leaving Paperclip reachable.
- Given no window labelled `ask`,
  then the step fails as `NO_WINDOW`.
