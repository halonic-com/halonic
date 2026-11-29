# Decision: the Changes click step compares the heading's position on screen, and `kit.list-plain-edges` names a heading drawn beside a plain List

- Task: HAL-21449
- Approval: Liam's approval note on #7052 asked for the `kit.list-plain-edges` change; Julian's review of #7052 asked for the click step's; Liam signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:t3ywL3E3E4Ph6WiTM9ukdF1SKAE8P1LV5U8zcdmzrFETWRv2RAbDsHozvtRuwJVPZaYyiKNs0zBQUSaeI0UVCw==

## What changes

- `studio-click-test.changes-plain-lists`: `HEADING_INSET` now compares where the heading's words and the first row's content start on screen (each element's left edge plus its left padding, within a pixel), not the two padding values, which the kit's jsdom tests already check. New examples: a heading and rows both 16px in fail as `PLAIN_ROW_SIZE`; a heading whose box sits 4px right of the rows' fails as `HEADING_INSET`; a page saying "Couldn't load changes" fails as `CHANGES_LOAD_FAILED`.
- `kit.list-plain-edges`: a heading drawn beside a plain List with `InsetListHeading inset="plain"` starts 12px in as well, with an example. The kit already does this since #7052, and its test "starts a heading drawn beside a plain List at its 12px with the plain inset" already checks it.

## Why

Review of #7052 (HAL-21397): comparing paddings alone would pass a heading whose box is off the rows' box, and the step's tests left two failure codes unchecked. The kit requirement didn't yet cover the heading Changes draws outside the List.

## Tests

No test was skipped, weakened or deleted. The `HEADING_INSET` test now expects the on-screen positions in its note. New in `changes-plain-lists.test.ts`: both insets 16px (`PLAIN_ROW_SIZE`), the heading's box 4px off with equal paddings (`HEADING_INSET`), the heading's box 1px right (passes, within the pixel's tolerance), the heading's box 2px left (`HEADING_INSET`, which checks both directions), and "Couldn't load changes" (`CHANGES_LOAD_FAILED`).

## Covers

- studio-click-test.changes-plain-lists
- kit.list-plain-edges
