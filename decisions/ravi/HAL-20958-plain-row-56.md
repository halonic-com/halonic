# Decision: a plain List's row without an avatar is 56px, and a list heading can keep a count chip at its line's end

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-20958 (follow-up to the look check of #6910 on HAL-20951, part of the build plan on HAL-20617). Liam approves the change in review on HAL-20958.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:aa0oRb7VMlnCR17UkUysKJk3Uwlx1U+cAEsqy+FdKuaIHM+++NSk+6spDIQLFljRdyvQ58a7JOyPRbl/wwhsAg==

## What changes

`kit.plain-row-size` (unreleased): the exact 72px row, with 6px above and below, is now for a plain `List`'s row that has an avatar, as the Inbox's and the Messenger's. A plain `List`'s row without an avatar, such as an icon row in Changes, gets a 56px row: at least 56px high with 6px above and below, so a title (24px) over a meta line (20px) makes exactly 56px. A `PlainRow` without a picture keeps its 12px padding. A plain List's skeleton rows without an avatar block get the same height and padding, so nothing moves when the rows arrive. A new example covers an icon row and its loading rows.

`kit.plain-row-fit` (unreleased): its 72px rule now says "rows with an avatar", following the change above; its example's row has an avatar.

`kit.list-heading` (released in 0.1.0): a new `end` layout, for a chip such as a count: the chip sits at the end of the name's line with no "·" (a comma for screen readers), and the name wraps rather than being cut. The name keeps at least 60% of the line; when the chip doesn't fit beside that, it moves to its own line under the name, at the start (Noah's look check, HAL-21396). `inline` and `stacked` stay as they were. Two new examples cover it.

Tests changed to follow:
- `list-plain-fit.test.tsx`: its row gets a sidebar `Avatar`, so the test still checks the 72px row it was written for. No assertion was removed or loosened.

New: `source-control.plain-lists`, with two tests in `plain-lists.test.tsx`; for `kit.plain-row-size`, a test of a plain List's icon row and row with nothing before it, and one that its loading rows match it, in `plain-row-size.test.tsx`; for `kit.list-heading`, a test of the `end` layout in `list-heading.test.tsx`. No test was skipped or weakened.

## Why

The look check of #6910 (HAL-20951): a plain row sized for a 48px picture looks empty with a 20px icon, and Changes and History, whose rows have an icon or nothing before them, should use the plain look at 56px. With 12px padding a row with a meta line would be 68px, barely below the 72px found too tall, so the padding is 6px, as on the 72px row (round 1 of the review on HAL-20958). "Since your last version · 3 items" in a narrow list column dropped the count to its own line behind a loose "·", and at 900px the name was cut.

## Covers

- kit.plain-row-size
- kit.plain-row-fit
- kit.list-heading
- packages/studio/kit/src/list/list-plain-fit.test.tsx
