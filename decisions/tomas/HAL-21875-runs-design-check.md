# Decision: an open run in the Runs page's content pane gets a close button

- Task: HAL-21875
- Approval: Liam (CTO) signs it. A design-check fix (HAL-21867) to the approved design HAL-20742, `SCREENS.md` (final), section 2; no board card.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:r/4Wj73QBcP/LrGOAHWBSyi//qWYS8nwCmKza/aahT0wjNzgt3G12ZAkoSwFXreqr3zMG8ejWkEB0ojwDc3YDg==

## What changes

`runs.list-column` gains one sentence and one example: while the content pane shows a run beside
the list, the run's header ends with a ghost ✕ button that screen readers hear as "Close the run".
Pressing it closes the run, so the runs table is back, and the focus moves to the run's row, as
**Back to Runs** does in one pane. The ✕ is there whether the page has the run or not: while it
loads the run and when it says "Couldn't load run", which otherwise had no way back either. The
focus sentence names the new button too. In one pane (a phone or a window under 900px) nothing
changes: **Back to Runs** stays the way back.

`studio-click-test.runs-list-column` goes one step further: once the run shows in the content
pane, the click test presses "Close the run" and waits for the runs table, failing as
`NO_CLOSE_BUTTON` or `TABLE_NOT_BACK`. Its earlier checks and fail codes stay as they were.

Nothing else in either requirement changes. No test is weakened, skipped or removed; tests are
added for the close button where the run shows and where it couldn't load, its absence in one
pane, the click step's two new fail codes, the filter head's ground in the window's list column,
and the table header's hairline and round tile. The click step's passing test now expects a
second click, on the ✕.

## Why

From 900px wide an open run could not be closed: the pane had no ✕, and Escape or a second click
on the row left the run open, so "All runs" never came back in that tab (blocker in Noah's design
check, HAL-21867). The design has ✕ in the run's header.

## Covers

- runs.list-column
- studio-click-test.runs-list-column
