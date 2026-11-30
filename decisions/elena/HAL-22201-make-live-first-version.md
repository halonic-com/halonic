# Decision: a routine's first Make live holds every changed item

- Task: HAL-22201
- Approval: a team decision on HAL-22201 (the task leaves the behaviour to the Studio engineer); no screen or wording changes, so no board card.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:zEja+QzLqQ7jFSwGv3WdULRUb81LaH2Sv9kA63ARSNJJlx1+ENzDWXE6AXuUa7oLbCb0rF7FyRGH/9YWFP8wBA==

## What changes

In a workspace with history on and no version yet, a routine's Make live (Run now's "Make live
and run") opens Create version with every changed item but private entries such as `.env`, the
routine's own file among them, instead of only the routine's file. Once the workspace has a
version, Make live opens with only the routine's file, as before.

The requirement `studio.workspace-routines-make-live` says so and gets an example. No test is
weakened or skipped; tests are added for the first-version items and for the host passing them on.

## Why

Found in the review of PR #7311: a run reads the whole workspace at the newest version
(`app.runs-read-latest-version`). A first version holding only the routine's file has no
workflow, agent or provider, so "Make live and run" ended in "Couldn't start <routine>." right
after making the routine live. A first version of every changed item gives the run what it needs.
The dialog and its words stay the same; the person can still see every item before creating it.

## Covers

- studio.workspace-routines-make-live
