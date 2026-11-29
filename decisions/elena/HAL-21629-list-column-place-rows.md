# Decision: the Studio | Files switch stays above a place's own list in the window's list column

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21653 (option 1, which replaces option A on HAL-21628); the Files case on https://paperclip.halonic.com/HAL/issues/HAL-21641 (option b)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:CjcCGOy3clR5jBU4fjKGEbADmnZF4xygY1cmkF2qCCcEJDuUqhllEYRNW3vmWVjGe2kStZ0W9BTJTznICy6gDw==

`shell.rail-frame` changes one line and gets two examples. From 900px, while the active tab shows a
place with its own list column, the window's list column showed that list in place of everything,
so the Studio | Files switch was gone and `showSidebarView("files")` showed nothing (HAL-21062).
The column now keeps the switch, with the place's list under it on the Studio side, still in place
of the places; the rail entry's other places stay as section rows below the list
(`shell.list-column-sections`). While Files or another view is picked, the column shows that view
and the place's page draws its own list beside its content, so the list is never missing.
`shell.list-column-sections` gets the same switch condition and one example: on a place listed as a
section row, such as Pull requests, the column shows the Files view while Files is picked, and the
entry page's list with that place's row marked once Studio is picked again. Under
900px nothing changes. An item kind's list (HAL-21069) and a rail entry page's list (HAL-21389,
`shell.rail-entry-page`) keep the whole column, switch included, as before.

Tests: three new tests in `place-list-column.test.tsx` check the switch above the list, the Files
view when picked, the page's own list while Files shows, and an item kind's list staying in the
column, once, while Files is picked. A new test in `rail-entry-page.test.tsx` checks the same for
a rail entry page's list. A new test in `place-list-sections.test.tsx` (`shell.list-column-sections`)
checks the Files view on Pull requests and the Changes list back, its row marked, on Studio. No test
was changed, removed or skipped.

## Covers

- shell.rail-frame
- shell.list-column-sections
