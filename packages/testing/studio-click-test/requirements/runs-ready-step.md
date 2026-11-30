# studio-click-test.runs-ready-step

- Status: active
- Since: unreleased
- Source: HAL-21485 (load time D): a user-visible Studio requirement comes with a click step (`docs/guides/checks.md`, HAL-18716)

When the step `studio-click-test.demo-workspace` has run, the click test shall put the main window on the demo's workspace with no Settings over it and read the page every 2 seconds, for up to 90 seconds, until it no longer shows "Getting runs ready…" (`shell.runs-ready-item`), the words taken from the shell's own words file. A blank or failed read shall not count as the words gone. It shall pass once a page with text no longer shows the words, and its note shall say "\"Getting runs ready…\" showed, then went." when it read them at least once. It shall fail as `RUNS_NEVER_READY` when the words still show after 90 seconds, with the last words on the screen in its note, as `NO_PAGE_TEXT` when its last read after 90 seconds is still blank, and as the workspace step's own code when it can't reach the workspace. Because the click test can't hold the agent host back, it shall not fail when it never reads the words.

## Examples

- Given a window that shows "Getting runs ready…" on its first read and not on the next,
  then the step passes, and its note says the words showed, then went.
- Given a window that never shows "Getting runs ready…",
  then the step passes without a note.
- Given a window that shows "Getting runs ready…" on every read,
  then the step fails as `RUNS_NEVER_READY` after 90 seconds.
- Given a window whose page reads blank once between two reads that show "Getting runs ready…",
  then the step goes on reading, and passes only once a page with text no longer shows the words.
- Given a window whose page reads blank on every read,
  then the step fails as `NO_PAGE_TEXT`.
- Given a main window on Welcome whose Open demo can't be pressed,
  then the step fails with the workspace step's own code, never as `RUNS_NEVER_READY`.
