# Decision: set_next_step refuses a monitor over 60 minutes unless it waits on the merge queue or a schedule

- Task: HAL-21742
- Approval: the board asked for the root-cause fix of the repeated stalls on 29 Nov (HAL-18422, the board supervisor's line); Chief planned it as HAL-21742 and handed it to the board supervisor (https://paperclip.halonic.com/HAL/issues/HAL-21742). A team process change with no board card (HAL-2282 rule).
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:pC3/qjrUFdmvN17bDrYS1wMaFu/bLn0TUyqRsAROm/vDh2eQHM4xygPvfEm1S+1Bd7yJnclPm6V3g1d/DqGiBg==

## What changes

On 29 Nov 21 builder tasks sat in_progress for 2 to 14 hours with no run; 12 of them had 6 to 24
hour monitors set right after approval, while the Merger held the PR for Julian's security
sign-off or Liam. A monitor doesn't wake the person a hold names; assigning the task to them does.

`set_next_step`'s monitor takes an optional `waitingOn` (`ci`, `review`, `merge-queue`,
`schedule`). A first check over 60 minutes needs `merge-queue` (approved, the Merger holds it for
nothing but the queue) or `schedule` (a planned wait). Anything else is refused with a message that
says to assign the task to the person the hold names with `finish_run`. The monitor's notes name
what it waits on. `waitingOn` is what the agent says; checking it against `pr_status` when `ref` is
a PR is a follow-up.

The requirement `paperclip.task-next-step` gets two examples. One test changes: the 360-minute
monitor in "defaults to 4 checks" now says `waitingOn: "merge-queue"`; one test is added for the
refusal. No test was weakened or skipped.

## Covers

- paperclip.task-next-step
