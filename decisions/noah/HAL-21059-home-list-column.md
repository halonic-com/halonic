# Decision: Home's list column goes in the window's list column

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21051 (the maintainer's OK on the plan for HAL-21050, which names Home's move; follow-up HAL-21059); one shape for every list on https://paperclip.halonic.com/HAL/issues/HAL-21645 (option 1); the Files case on https://paperclip.halonic.com/HAL/issues/HAL-21641 (option b)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:GJ1IE58GEjhazlVuL+KIj0mrZ0Opr+Yn/oM7uAaNVFmS6HphoGNxA4zl1LZgUR8/VFolJtdFngYuyzTOyfdnAA==

`shell.home-view` changes one line and gains examples. Home drew its feature's list column inside the
page, beside the window's own list column, so Home showed two list columns from 900px, as Changes did
before HAL-21050. From 900px the window now shows Home's list in its list column, on the path a
place's own list takes since HAL-21629 (`shell.rail-frame`): under the Studio | Files switch and in
place of the places. Home's page is then the content pane alone. The shell keeps Home's open item
for each tab, as for a place, so it stays when the window crosses 900px.

The line "about 34% of the page wide and at most 380px" no longer holds always: it now holds only
while the page draws the list itself from 900px. That is while Files or another view is picked on
the switch, when the column shows that view, and while the person picked another rail entry that
opened no page, when the column keeps that entry's places. In both cases Home's page draws the list
beside the content pane, so the list is never missing. Under 900px and on a phone nothing changes.

The list is its own scroll area in the window's list column (`data-place-list-scroll`), for every
list drawn there, so a list longer than the column scrolls and the section rows below it stay put.
No other requirement's text changes. An item kind's list, such as Code's, keeps the whole column as
HAL-21629 left it, and no Help row shows below a list: both follow on HAL-21703, as decided on
https://paperclip.halonic.com/HAL/issues/HAL-21702 (option 1).

The desktop app doesn't register Home's feature yet, so nothing a user sees changes until it does;
the changeset and the click step come with the pull request that registers it.

One test changed with the line: "draws the list column beside the content pane" checked the 34% and
380px classes on a column inside the page; it now checks that the list is in the window's list column,
that the window has one such list and that the page holds the content pane. New tests check the
switch above Home's list, the page's own list while Files is picked (with the open item kept), the
page's own list while another rail entry's places show, the scroll area, and the open item across
900px. No test was removed.

## Covers

- shell.home-view
