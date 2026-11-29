# Decision: a plain List's row without an avatar wraps its meta line with `wrapMeta`

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21625 (Noah's look check of #7000 on HAL-21050, part of the build plan on HAL-20617). Liam approves the change in review on HAL-21625.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:1N89WeacDEdlJiPLq4ZTnZbc7/xVR4U6Tr31Vn94/f5JT6eNabvT/8MwgGYrq1PUKxYKrqT+c6SaXU0TiMbaAw==

## What changes

`kit.plain-row-fit` (unreleased): the rule that keeps the meta line on one line, with `wrapMeta` too, now names the row with an avatar, the 72px sidebar row it was written for. A plain row without an avatar, which already grows from 56px (`kit.plain-row-size`), wraps its meta line with `wrapMeta` as `kit.list-wrap-meta` says. A new example covers an icon row.

`kit.list-wrap-meta` (unreleased): its last sentence follows: a row with an avatar in a `plain` List keeps its meta line on one line.

No existing user changes: the only plain List rows with `wrapMeta` today are the Inbox's, and each has an avatar. Changes' item rows (icons, no avatar) now set `wrapMeta`.

Tests: a new test in `list-plain-fit.test.tsx` for an icon row's two-line meta line and its growing row. The existing tests are unchanged; no test was skipped or weakened.

## Why

The look check of #7000: in the window's list column, at most 380px wide, a changed item's line "Agent · Instructions edited: 1 sentence changed" is still cut at 1280 and at 900. The 72px rule exists so a sidebar row with a picture keeps its exact height; an icon row has no fixed height, so a second line costs nothing there.

## Covers

- kit.plain-row-fit
- kit.list-wrap-meta
