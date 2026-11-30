# Decision: a routine's Make live holds the edited settings a new item may need

- Task: HAL-22310
- Approval: HAL-22310 (a team decision; the task leaves the choice to the Studio engineer; no screen or wording changes, so no board card)
- Kind: user-visible
- Signature:

## What changes

Once a workspace has a version, a routine's Make live (Run now's "Make live and run") still opens
Create version with the routine's own file and the changed items in no version yet that its run
loads (HAL-22233). When at least one such new item goes in, it now also holds the edited files
the run loads that a version already has, other than workflows and agents: `models.yaml`, a
provider, the hub's file. A file with staged and unstaged edits goes in once. Edited workflows
and agents a version has still stay out, and with no new item nothing else is added.

The requirement `studio.workspace-routines-make-live` says so and gets one example. No test is
weakened or skipped; tests are added.

## Why

Found in the review of PR #7359: a new agent that uses a new alias added to an already-versioned
`models.yaml` went into the version without the alias, so "Make live and run" ended in
"Couldn't start <routine>.". Of the two options on the task (put the needed edits in, or have the
dialog say what is missing), putting them in makes the run start with no new screen or words.
Working out exactly which alias or provider a new item uses would tie Make live to each file
kind's references; a new item is the only time a settings edit can be needed, and the person can
still see and untick every item before creating the version.

## Covers

- studio.workspace-routines-make-live
