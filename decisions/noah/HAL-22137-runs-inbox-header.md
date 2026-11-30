# Decision: Runs and Inbox head their lists with the kit's list column header

- Task: HAL-22137
- Approval: team decision on an approved design (the list header recipe in `COMPONENTS.md` on HAL-20672, drawn in the frames on HAL-20742); the maintainer's OK of the plan on HAL-22138, who reviews the pull request and signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:xpS4f5hW+P8yfLdnFxSqUVbNk4AdsYKqFeRvaJSNSIoZ1gxaZ4cp/9XlsJV53wGZcOZEu2R5kEBgRxHqlawNDA==

## What changes

The Runs list and the Inbox's list now start with the same header, the kit's `ListColumnHeader`: a 64px bar with the title in `text-list-title` (22px on a 28px line), 20px from the column's edge. Before, "Runs" was 28px on a 36px line, 16px from the column's top, and "Inbox" was 14px medium, 8px from the top.

What each header offers stays: "N running" beside "Runs", the summary line with **Costs ›** under it, and **New request** at the end of the Inbox's bar. No new actions and no new words. A phone's Inbox keeps its title for screen readers only, and with one pane at a time **New request** stays a row under the header.

Two new requirements, `runs.list-header` and `inbox.list-header`, say this, with their own tests. Two tests of existing requirements follow the new header and nothing else in them changes:

- `runs.app-list`: the heading's text is now read as "Runs, 1 running", with the comma the kit's header gives screen readers, where the test expected "Runs1 running".
- `inbox.page`: the list's `h1` is now expected in `text-list-title`, where the test expected the sidebar's `text-body-strong`.

No requirement's sentence is edited, and no test is skipped or deleted.

## Why

The design check of Runs and Inbox (HAL-21867, finding 7) and the UX check (HAL-21684, gaps X1, I1 and R7) found the two list columns with different heads, neither of them the recipe: switching between the two places, the title jumped in size and place.

## Covers

- runs.app-list
- inbox.page
