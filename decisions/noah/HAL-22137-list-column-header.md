# Decision: a List's open row has the grey tint and no bar, as a plain List's

- Task: HAL-22137
- Approval: team decision on an approved design (the list frames on HAL-20742 show the grey tint with no bar in every list column); the maintainer's OK of the plan on HAL-22138, who reviews the pull request and signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:7yelHwdMxJfvXDOshP3sp7venXfSxz6FtF8InSBU/Ep/KrIfli047JoMbXSpodpTbVwBdrsnkK2HSyf7teFsBg==

## What changes

The row a `List` names with `current`, the open one, now has the `surface-muted` fill and no accent bar in every List, as it already had in a `plain` List. It keeps the outline in forced colours and `aria-current`. Before, it had the selected look: the `accent-soft` fill and the 2px blue bar.

Rows picked with `selection` keep the `accent-soft` fill and the bar, and a row that is both picked and open keeps that picked look: "picked" and "open" stay apart.

The open row of every List that isn't `plain` changes with it: the Runs list, Home's list column, the recent chats sheet, Done proposals, Every step, History and the phone's More page.

`kit.list` has its sentence about the current row edited and one example added. `kit.avatar-on-row-fill` gains the current row of a bordered or flush List: that row is now filled `surface-muted` too, so it sets `data-fill="muted"` and an Avatar's neutral tile on it steps up to `surface`; its last example is split in two. The tests of both follow: `list-current.test.tsx` now expects the grey tint and no bar on the current row and still expects the blue fill and bar on a picked row, and `avatar-on-row-fill.test.tsx` expects the mark on a bordered List's current row, where it expected none. No test was skipped or deleted.

The new part `ListColumnHeader` and its requirement `kit.list-column-header` are in the same pull request; they are new and edit nothing.

## Why

The design check of Runs and Inbox (HAL-21867, finding 8) found two looks for the open row: blue with a bar in the Runs list, grey with no bar in the Inbox. The approved frames show the grey tint in both. One look for "open" in every list column, and a different one for "picked", is also easier to read: the blue fill then always means a row the user ticked.

## Covers

- kit.list
- kit.avatar-on-row-fill
