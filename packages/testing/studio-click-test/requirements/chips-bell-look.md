# studio-click-test.chips-bell-look

- Status: active
- Since: unreleased
- Source: HAL-20794, split from HAL-20759: the new design's chips and the Notices bell (HAL-20617, HAL-20675)

When the Try it step shows the demo's Agents list, which the demo's two hubs give Hub chips, the click test shall read, before it opens Writer, the least height of the first chip in the row named Hub, and its pill's corner. It shall fail the step as `FILTER_CHIP_LOOK`, naming what it read, unless the chip's least height is 32px (`min-h-control-md`) and its corners are at least half that, a full pill (`kit.filter-chips`). Where no Hub row shows within 10 seconds, it shall fail the step as `NO_FILTER_CHIPS`.

The click test shall have a step, just before the Changes plain lists step turns the demo's history on (`studio-click-test.changes-plain-lists`), that makes a routine's run fail and reads its Notices row (`inbox.notice-bell`). No click makes a run fail, so the step shall put a reply the demo's test model can't give first in the Reporter's replies in the demo's `providers/mock.yaml` (keeping the file's line ends), open the demo again, open Routines from the Places list once Library on the rail is open (the entry that holds it, `shell.rail-frame`), and press Weekly report's Run now. It shall put the file back as it was, whether the step passes or fails. Once the Inbox lists "Weekly report failed at …", it shall fail the step as `NOTICE_BADGE` if the row holds a `data-avatar-badge`, read first, since a badge wraps the tile in a holder. It shall then read the row's first child, its tile, and fail the step as `NOTICE_TILE` unless the tile is 48px high with corners at least half that and has a fill, and as `NO_NOTICE_BELL` unless the tile holds the bell's stroke (`KindIcon` `notice`). Where Routines doesn't show in the Places list, it shall fail as `NO_ROUTINES`. Where the demo's script has no Reporter replies, it shall fail as `NO_REPORTER_SCRIPT` and write nothing; where the notice doesn't show within 90 seconds, as `NO_NOTICE`.

## Examples

- Given the Agents list's first Hub chip computes a 28px or a 36px least height,
  when the Try it step reads it,
  then the step fails as `FILTER_CHIP_LOOK`, naming what it read, and doesn't open Writer.
- Given Weekly report's run fails and its notice's tile holds the bell on a 48px round, filled tile with no badge,
  then the step passes, and `providers/mock.yaml` is as it was before the step.
- Given the notice's tile shows no bell,
  then the step fails as `NO_NOTICE_BELL`, and `providers/mock.yaml` is still put back.
