# studio-click-test.rail-count-step

- Status: active
- Since: unreleased
- Source: HAL-21413: the click step for `shell.rail-count`, the rail's waiting count (HAL-20673 rail flows, line 36)

When the rail count step runs, after the wait card step (`wait-card`) has left the demo's Support reply waiting in the Inbox, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, and wait up to 30 seconds for the icon rail's Inbox button to be named with a waiting count, "Inbox, " then the count and " waiting". The step shall need the wait card step, so a build that runs it runs the wait card step first, and the step is skipped when the wait card step fails. It shall pass once that button shows, and give the window its size back whatever it found. It shall fail as `NO_RAIL_COUNT` when the rail's Inbox keeps its name alone, and as `NO_INBOX_IN_RAIL` when the rail shows no Inbox button.

## Examples

- Given the demo with one reply waiting,
  then the step passes, and the window is 800 × 600 again.
- Given a rail whose Inbox gets its count only after the step first looked,
  then the step looks again, finds it and passes.
- Given a change only to the step's file,
  then the build runs the wait card step before it.
- Given a rail whose Inbox is named "Inbox" alone,
  then the step fails as `NO_RAIL_COUNT`.
- Given a rail with no Inbox,
  then the step fails as `NO_INBOX_IN_RAIL`, and the window gets its size back.
