# Decision: a rail entry picked with no page is `aria-current="true"`, not `"page"`

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-20944 (the accessibility check of #6906; Nora's review of #6912 asked for this note). Liam approves the change in review on HAL-20944.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:FihEdQa2BVQe/PugWXHQAHeg8vRzHyRV0lrqtcua97qxpTVEvKp1gFoOTLfOaAJpNE+qs+UzAKydwKNodrbpAg==

## What changes

`shell.rail`: the selected entry stays `aria-current="page"` while it holds the active tab's page; an entry picked that opened no page is `aria-current="true"` (`shell.rail-current`). The rail's name "Apps" comes from #6913 (HAL-20676), which landed first.

`kit.rail-button`: the selected button is `aria-current="page"`, or `aria-current="true"` when it is given the new optional `current="true"`, with the same look. A new example covers it.

One test is loosened on purpose, because a selected entry can now be `"true"` as well as `"page"`:
- `packages/studio/shell/src/rail/window-rail.test.tsx`: the `shell.rail-frame` tests' "selected" helper reads any `aria-current`, so those tests no longer check `"page"` on each selected entry. A new `pages()` helper puts `"page"` back where the entry holds the page: Home at the start and Inbox after its click.

`rail-dot.tsx` finds the selected button by any `aria-current`, so the white dot (`shell.rail-dot`) still moves to an entry picked with no page.

New tests: the window names no two `nav`s alike; an entry picked with no page (a test entry named Messenger) is `"true"` with no entry `"page"`; the kit's `current="true"`; the white dot travels to that pick; and the click test's new `rail-current` step (`studio-click-test.rail-current-step`) checks the two landmarks in the installed app. Since #7146 (HAL-21060) every entry on the demo's rail opens a page, so the installed app has no pick without a page to click; the shell's tests cover it. No test was skipped.

## Why

A screen reader announced an entry picked with no page, then Messenger, as the current page while the page still showed Home.

## Covers

- shell.rail
- kit.rail-button
