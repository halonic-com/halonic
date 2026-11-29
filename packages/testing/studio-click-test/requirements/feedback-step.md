# studio-click-test.feedback-step

- Status: active
- Since: unreleased
- Source: HAL-21363, the post-merge check HAL-21356 of #7007

When the card steps have run on the connected Paperclip, and before Disconnect, the click test shall check Send feedback while Studio can't reach Paperclip: in a 1280 × 800 window, it first opens the demo when the main window shows Welcome, as after a restart, while Paperclip can still be reached; then, with the recording proxy dropping every call Studio makes to the test Paperclip and ending the ones already open, it opens Settings › Connections again until the row says "Offline", for at most two minutes, as the host finds Paperclip gone only at its next read; then it closes the demo to Welcome and opens it again, so the window reads its connections anew. Before the press, when Halonic Inbox or Halonic Messenger is open, it calls the shell's `show_main_window` from that window, as its Open Halonic does, to give the main window the system's focus. Ctrl+Shift+F, pressed again every 2 seconds while no overlay shows, for at most 30 seconds, then shows the selection overlay, with "Drag to select an area"; Enter, pressed until it is heard, opens the Send feedback dialog for the whole window, which shows "Studio is offline" and its line (`feedback.send-states`); and Esc closes the dialog. The step shall make the test Paperclip reachable again, pass or fail, wait the same way for the row to say "Connected", and then close and reopen the demo once more, so the steps after it find the connection online. It shall fail with its own code, `NOT_OFFLINE`, `NOT_ONLINE_AGAIN`, `NO_OVERLAY`, `NO_SEND_DIALOG`, `NO_OFFLINE_NOTE` or `SEND_DIALOG_STAYED`, and the screen's last words. On `NO_OVERLAY` the note names the open windows by label and what the shell answers the step's own call of `plugin:feedback|start`; when that call takes a still, the step lets it go with `plugin:feedback|end`.

## Examples

- Given Send feedback that says "Studio isn't connected to Paperclip" instead,
  then the step fails as `NO_OFFLINE_NOTE` with the screen's last words.
- Given a row that says "Connected" twice and then "Offline",
  then the step opens Settings › Connections a third time and goes on.
- Given the main window on Welcome,
  then the step opens the demo before the test Paperclip is made unreachable.
- Given a row that stays "Offline" after the test Paperclip is back,
  then the step fails as `NOT_ONLINE_AGAIN`.
- Given no Settings › Connections to open,
  then the step fails as `NOT_OFFLINE` and the test Paperclip is reachable again.
