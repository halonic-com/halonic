# Decision: the app spots a code folder inside a workspace project, so Code shows on the rail

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21331 (found by the click test's Code step, HAL-21076). Liam approves the change in review on HAL-21331.
- Kind: user-visible
- Signature:

## What changes

`studio.folder-facts` (unreleased): the open folder's facts no longer say "no code folder inside" for every folder. The app lists the folder's files through the Files host and says a code folder is inside while a file lies in a top-level folder, such as `src/`, that the workspace format doesn't use (`PROTECTED_TOP_NAMES` in `@halonicjs/format`), that isn't hidden, and that isn't `examples/` or the agents' `files/`. It lists the files again when the Files host says they changed, uses only the newest answer, and keeps the last answer when a listing fails. So Code shows on the rail for such a workspace (`files.rail-entry`), as `desktop-rail-entries` already says it should.

Tests changed to follow:
- `folder-facts.test.ts` gives `FolderFactsFromServices` a fake Files host, and its "counts nothing without an Inbox" test passes `files: undefined`; it still expects no code folder inside.
- Its "stops listening" test now also checks the Files host is no longer listened to.

New: five tests in `folder-facts.test.ts` under "code folder inside". No test was skipped or weakened.

The Acme demo keeps no code folder, so it shows no Code: whether the demo should hold code is the board's choice, and the click test's Code step opens an invented folder with `src/` instead.

## Why

The rail's rule for Code (`files.rail-entry`) read a fact the app hard-coded to `false`, so the installed app never showed Code, and the click test's Code step failed as `NO_CODE_IN_RAIL`.

## Covers

- studio.folder-facts
- apps/studio/src/studio/folder-facts.test.ts
