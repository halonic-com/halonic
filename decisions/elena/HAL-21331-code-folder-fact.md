# Decision: the app spots a code folder inside a workspace project, so Code shows on the rail

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21331 (found by the click test's Code step, HAL-21076). Liam approves the change in review on HAL-21331.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:qt0vdebkB+5a5xz98PMurF+4LXQJF9T06onPD+93gdbgJkli7JhTC12KML93UKohQBk2TEYaUwjG5LOt70yiCQ==

## What changes

`studio.folder-facts` (unreleased): the open folder's facts no longer say "no code folder inside" for every folder. They follow the approved definition (HAL-20673 `rail-flows`, revision 2, section 0): a workspace project has a code folder inside while it holds a file in a top-level folder, such as `src/` or `repo/`, that no registered kind places (read from the kinds' places), whose name doesn't start with `.` and that isn't `node_modules`. Leaving out the folders git ignores comes with HAL-21349. The app lists the folder's paths without stepping into the kinds' folders or `node_modules`, at most once a second while files change, uses only the newest answer, and keeps the last answer when a listing fails. So Code shows on the rail for such a workspace (`files.rail-entry`), as `desktop-rail-entries` already says it should. The Acme demo shows Code too, through its `examples/` folder, which no kind places.

Tests changed to follow:
- `folder-facts.test.ts` gives `FolderFactsFromServices` a fake paths source. Its "counts nothing without an Inbox" test passes `paths: undefined` and still expects no code folder inside.
- Its "stops listening" test now also checks that the paths are no longer listened to.

New: ten tests in `folder-facts.test.ts` under "code folder inside", and `code-folder-inside.test.ts`. No test was skipped or weakened.

## Why

The rail's rule for Code (`files.rail-entry`) read a fact the app hard-coded to `false`, so the installed app never showed Code, and the click test's Code step failed as `NO_CODE_IN_RAIL`.

## Covers

- studio.folder-facts
