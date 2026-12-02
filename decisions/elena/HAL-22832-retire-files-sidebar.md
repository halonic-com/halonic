# Decision: the Files sidebar view goes; Code's list column is the one way to the file tree

- Task: HAL-22832
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22831 (Liam's option A; asked for on HAL-22832)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:yFgrdyQQ8tBZrggCpVZnyaoLbfhZDq7xCV4rk5OGATNXvFpvYMes7s2xhOLoN/sGpmn/nYxVbhON9axeBKeFCg==

## What changes

The Files feature no longer adds its view to the sidebar. The shell shows the Studio | Files switch
only while some feature adds a sidebar view (`shell.sidebar-switch`), so the switch is gone from
every rail entry's list column. The rail's Code entry is now the one way to the file tree.

What used to show the sidebar's tree now opens Code's page in the active tab and goes to its list
column, through a new `showInCode(openItem, path)` in the Files `api.ts`:

- a file tab's **Rename** and F2 show the file in Code's content pane with its row's name field;
- a file tab's **Go to Files**, a broken file's **Show in Files** and the Library's **Open the docs
  folder** show the path's row in Code's list column.

Code's list column now takes these asks, but only while it is on screen, never from a page in a tab
behind. The shell is unchanged: the switch stays for future sidebar views.

Requirements reworded: `files.code-page`, `files.tree.reveal-request`, `files.ui.file-tab`,
`files.ui.file-tab-header`, `files.tree.keyboard` (one example), `library.open-docs-folder`, and the
click test's `studio-click-test.files-tree-step`, `studio-click-test.kit-steps` and
`studio-click-test.file-review-steps`. The `files.code-page` example where the person picks Files on
the switch is removed, as there is no switch to pick.

Tests changed, none skipped or weakened:

- `code-page-asks.test.tsx`: the two tests that said Code's list column leaves a file tab's Rename
  and a reveal request to the sidebar's tree now say it takes them, and two new tests say a Code page
  in a tab behind leaves them.
- `file-view-header.test.tsx`: Rename now opens Code's page instead of the sidebar's Files view.
- `library-docs-folder.test.tsx`: the button now calls `showInCode` instead of `showSidebarView`.
- The click test's steps 61 to 63 and 85 open Code from the rail instead of picking Files on the
  switch, so their tests no longer expect the switch back to Studio; step 61 now fails as
  `SIDEBAR_SWITCH_SHOWS` when the switch is still there, and the steps fail as `NO_CODE_IN_RAIL`
  in place of `NO_FILES_VIEW`.

New tests: Files adds no sidebar view (`feature.test.ts`), `showInCode` and Show in Files
(`show-in-code.test.ts`), and a file tab's Go to Files (`file-view.test.tsx`).

## Why

Two ways to the same tree, the switch and the Code entry, showed two trees and made every list
column carry a switch for one feature. Liam picked option A on HAL-22831: Code is the one way.

## Covers

- files.code-page
- files.tree.reveal-request
- files.ui.file-tab
- files.ui.file-tab-header
- files.tree.keyboard
- library.open-docs-folder
- studio-click-test.files-tree-step
- studio-click-test.kit-steps
- studio-click-test.file-review-steps
