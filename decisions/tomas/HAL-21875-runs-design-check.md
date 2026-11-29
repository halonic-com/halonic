# Decision: an open run in the Runs page's content pane gets a close button

- Task: HAL-21875
- Approval: pending, Liam (CTO). A design-check fix (HAL-21867) to the approved design HAL-20742, `SCREENS.md` (final), section 2; no board card.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:KIx/CjDc9EgIEdLyyGVAbMpDjUGG8iZjU5VwHsGGkJuSEgVHjdgy9naQ4g3X4LlwCLXZZ0G4BkY7omwiGlz6Cg==

## What changes

`runs.list-column` gains one sentence and one example: while the content pane shows a run beside
the list, the run's header ends with a ghost ✕ button that screen readers hear as "Close the run".
Pressing it closes the run, so the runs table is back, and the focus moves to the run's row, as
**Back to Runs** does in one pane. The focus sentence names the new button too. In one pane
(a phone or a window under 900px) nothing changes: **Back to Runs** stays the way back.

Nothing else in the requirement changes. No test is weakened, skipped or removed; tests are added
for the close button, its absence in one pane, the filter head's ground in the window's list
column, and the table header's hairline and round tile.

## Why

From 900px wide an open run could not be closed: the pane had no ✕, and Escape or a second click
on the row left the run open, so "All runs" never came back in that tab (blocker in Noah's design
check, HAL-21867). The design has ✕ in the run's header.

## Covers

- runs.list-column
