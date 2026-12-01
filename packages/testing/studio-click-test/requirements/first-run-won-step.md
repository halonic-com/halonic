# studio-click-test.first-run-won-step

- Status: active
- Since: unreleased
- Source: HAL-22406: the click step for gap G4 of the first-run flow check on HAL-22363 (`inbox.answered-view-close`, `first-run.you-did-it-run-again`)

When the first run's win step runs, after Disconnect has taken the Paperclip cards out of the Inbox and before the wait card step (`studio-click-test.wait-card-row`) leaves a run waiting, the click test shall, in a wide window (`studio-click-test.wide-window`), put Studio on Welcome, clear the first run's state on the device through a page script, click Open demo and wait up to 30 seconds for the window's title to name Support reply's page. It shall then click the guide card's Run your first workflow, the radio of Pick a model's "Just show me, with Sample answers", found by the label holding that title, and Continue, wait up to 3 minutes for the run's **Open Inbox** and click it, click Approve on the run's card, opening the card from its row in the Inbox's list when Approve doesn't show within 10 seconds, and wait up to 30 seconds for "Your first run is done.". It shall click that view's Close and read the focused element, failing as `FOCUS_LOST` unless it is the Needs you heading. When the pane then shows the line "Approvals and questions from your runs show up here." with **Run again** within 10 seconds, it shall click Run again and pass once the window's title names a run's page within 30 seconds, failing as `NO_RUN_PAGE` otherwise. When the pane shows the Inbox's request form instead, because something else waits in Needs you, it shall fail as `OTHERS_WAITING`; when it shows neither, it shall fail as `NO_RUN_AGAIN`. It shall fail as `FIRST_RUN_NOT_RESET` with what the page script said, as `DEMO_NOT_ON_SUPPORT_REPLY` with the window title it saw, and as `FIRST_RUN_NOT_STARTED`, `NO_OPEN_INBOX`, `NO_WAIT_ANSWERS`, `NO_YOU_DID_IT` or `NO_CLOSE` at the part that doesn't show, with the screen's last words. The step shall need Disconnect, so a click-test run that picks it also runs Disconnect before it. The step shall read its words from the first-run, runs and Inbox features' files, so a copy change moves the step with it.

## Examples

- Given the first run approved in the Inbox with nothing else waiting,
  when the step closes "Your first run is done.",
  then focus is on the Needs you heading, and Run again opens a run's page: the step passes.
- Given Close leaves focus on the page body,
  then the step fails as `FOCUS_LOST`.
- Given another item waiting, so the pane shows the request form after Close,
  then the step fails as `OTHERS_WAITING`, and the click test run fails with it.
