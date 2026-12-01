# studio-click-test.first-run-won-narrow-step

- Status: active
- Since: unreleased
- Source: HAL-22577: the narrow click step for gap G4 of the first-run flow check on HAL-22363 (`inbox.answered-view-close-one-pane`, `first-run.you-did-it-run-again`)

When the first run's phone-window win step runs, after Disconnect and before the first run's win step (`studio-click-test.first-run-won-step`), the click test shall put Studio on Welcome in a wide window (`studio-click-test.wide-window`), clear the first run's state on the device through a page script and size the window to 390 × 800, Studio's phone layout. There it shall walk the first run's win as the win step does: start the first run on Sample answers, approve its card and close "Your first run is done.", failing as `FOCUS_LOST` unless focus is on the Needs you heading, then click **Run again** beside "Approvals and questions from your runs show up here." inside the Inbox's list pane, and wait for a run's page whose run waits, failing with the win step's codes. A Run again only in the hidden item pane shall not count. When the list pane shows no Run again within 10 seconds, it shall fail as `OTHERS_WAITING` when the list holds a row, because something else waits in Needs you, and as `NO_RUN_AGAIN` otherwise. It shall then click that page's **Review in Inbox** or **Open Inbox** and Approve on the run's card, waiting out the card's guard, and pass once the card's Approve is gone within 10 seconds, so nothing waits for the win step after it, counting a driver error as an Approve still there; it shall fail as `RUN_AGAIN_WAITS` otherwise, and when it can click neither page button, or can't click the card's Approve. It shall give the window its size back whatever it found. The step shall need Disconnect.

## Examples

- Given a 390 × 800 window where Close on "Your first run is done." shows Run again under the Inbox list,
  when Run again's run waits and its card is approved,
  then the step passes and the window is 800 × 600 again.
- Given Run again's card whose Approve stays,
  then the step fails as `RUN_AGAIN_WAITS`.
- Given Run again's page whose card's Approve never shows,
  then the step fails as `RUN_AGAIN_WAITS`.
- Given Close that shows Run again only in the hidden item pane,
  then the step fails as `NO_RUN_AGAIN`.
- Given Close that leaves a row waiting in the list,
  then the step fails as `OTHERS_WAITING`.
