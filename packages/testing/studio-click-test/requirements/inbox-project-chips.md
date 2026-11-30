# studio-click-test.inbox-project-chips

- Status: active
- Since: unreleased
- Source: HAL-21959, from the review of #7203 (HAL-21877): the Inbox's project line is the first screen that draws the kit's `FilterChip`

Where the seed gives the card's task a project, so the Inbox draws its "Project" line, and the Inbox step shows the seeded card's row, the click test shall read, before it clicks the row, the least height of the first chip in the fieldset named "Project" and its corners. It shall fail the step as `FILTER_CHIP_LOOK`, naming what it read, unless the least height is 32px (`min-h-control-md`) and the corners are at least half that, a full pill (`kit.filter-chip`, `inbox.project-line`). Where no chip shows within 10 seconds, it shall fail the step as `NO_FILTER_CHIPS`.

## Examples

- Given the first Project chip computes a 36px least height,
  then the step fails as `FILTER_CHIP_LOOK`, naming what it read.
- Given it computes 32px with full corners,
  then the step passes.
