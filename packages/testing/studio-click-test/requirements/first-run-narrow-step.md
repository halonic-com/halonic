# studio-click-test.first-run-narrow-step

- Status: active
- Since: unreleased
- Source: HAL-22374: the click step for gaps G1 and G2 of the first-run flow check on HAL-22363 (`first-run.bar`, `shell.phone-opens-on-page`)

When the first run's phone-window step runs, the click test shall put Studio's window on Welcome (closing the shown workspace in a wide window, `studio-click-test.wide-window`), clear the first run's state on the device through a page script, so the demo starts the first run again, and size the window to 390 × 800, Studio's phone layout. There it shall click Open demo and wait up to 30 seconds for the window's title to name Support reply's page, click the guide card's Run your first workflow, wait up to 30 seconds for the first-run bar to show Something wrong? and Set up later, click Something wrong?, and, once Check this computer shows in an open dialog within 10 seconds, close it with Escape and click Set up later, passing when the bar's Set up later is gone within 10 seconds. It shall give the window its size back whatever it found, and fail as `WINDOW_NOT_RESTORED` when a run that passed can't give it back. It shall fail as `FIRST_RUN_NOT_RESET` when the page can't clear the state, as `NO_PHONE_WINDOW` when the window can't be sized below 600px wide, as `DEMO_NOT_ON_SUPPORT_REPLY` when Open demo shows another page, as `NO_GUIDE_CARD` when Run your first workflow doesn't show, as `NO_WAY_OUT` when the bar lacks Something wrong? or Set up later, naming what's missing, or Something wrong? can't be clicked, as `NO_CHECK_COMPUTER` when no Check this computer dialog opens, and as `BAR_STAYED` when Set up later doesn't take the bar away. The step shall read its words from the first-run and Check this computer features' words files and the workspace feature's demo start, so a copy change moves the step with it. It runs before the step that turns the demo's history on, since it closes the demo to reach Welcome, and it leaves no first-run bar over the steps after it.

## Examples

- Given a phone-wide window where Open demo opens Support reply and the bar's Something wrong? opens Check this computer,
  then the step passes once Set up later takes the bar away, and the window is 800 × 600 again.
- Given Open demo lands on Home,
  then the step fails as `DEMO_NOT_ON_SUPPORT_REPLY`.
- Given the bar shows Something wrong? but no Set up later,
  then the step fails as `NO_WAY_OUT`, naming "Set up later".
- Given Set up later leaves the bar showing,
  then the step fails as `BAR_STAYED`.
