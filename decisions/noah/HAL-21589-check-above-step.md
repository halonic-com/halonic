# Decision: a step that waits for its check says "Run the check above this step first."

- Task: HAL-21589
- Approval: HAL-21589, a finding of the post-merge words check HAL-21583: a team decision for the wording of one sentence on an approved screen; the maintainer's OK on the plan for the core package is asked on HAL-21591; the reviewer of the pull request signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:/bKnHG/fRQuLSmAyK9+PPC3XFKk721c3fWrCddkmGXOb6iGQipudN2xpKvkT8UFQBKf3fObXFp7KUDInu5ueAw==

## What changes

The sentence a stepper shows when a step is asked to run before its check changes from "Run the check before this step first." to "Run the check above this step first." It is one sentence in two places that must stay the same: core's `notCheckedYet` (`action-steppers.check-gate`) and the Studio feature's `notJudgedMessage` (`action-steppers.changed-check-gate`). Both requirements quote it, so both are edited, along with the draft `action-steppers.shell-check-gate` and the two tests that spell the sentence out. Only the words change: every test still runs and makes the same checks.

## Why

"Before … first" says the same thing twice. "Above" names where the check is in the stepper, so the person knows which step to run.

## Covers

- action-steppers.check-gate
- action-steppers.changed-check-gate
