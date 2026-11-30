# Decision: a routine's Make live holds what its run needs that no version has

- Task: HAL-22233
- Approval: a team decision on HAL-22233 (the task leaves the behaviour to the Studio engineer); no screen or wording changes, so no board card.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:GEKckV++WmkhLvXjLIzTtAoKauJh6aP8IJ78jtOufi5jUEOU0MNqlUEKzNm+8ihQSk8fvxH9K6ehagGE0inKBA==

## What changes

Once a workspace has a version, a routine's Make live (Run now's "Make live and run") opens
Create version with the routine's own file and the changed items in no version yet that the
routine's run loads: its workflow, the workflows and agents it uses, their subagents (or the
agent it runs and that agent's subagents), and the new files of its hub or the workspace's root, such as the hub's file. Private entries such as
`.env` stay out. Changed items a version already has, other routines and other hubs' files stay
out, as before. While the workspace has no version, Make live still opens with every changed item
(HAL-22201).

The requirement `studio.workspace-routines-make-live` says so; its first example now names a
routine whose agent every version has, and two examples are added; the second has the
routine's workflow run a changed agent a version has, which stays out. No test is weakened or
skipped; tests are added for both cases and for which files a run loads.

## Why

Found in the review of PR #7326: a run reads the whole workspace at the newest version
(`app.runs-read-latest-version`), on the page's engine and the shell's background engine alike.
After an agent's own Make live from its page (a version of only the agent's file), or with a new
workflow and routine in a workspace that already has versions, Make live made a version of only
the routine's file, so "Make live and run" ended in "Couldn't start <routine>.". The dialog and
its words stay the same; the person can still see and untick every item before creating it.

A new agent that depends on an edit to a file a version already has, such as a new alias in a
changed `models.yaml`, still breaks the run: that edit stays out. HAL-22233's follow-up task
takes that case.

## Covers

- studio.workspace-routines-make-live
