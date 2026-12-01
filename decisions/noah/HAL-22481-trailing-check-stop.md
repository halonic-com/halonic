# Decision: a check with no step left stops nothing

- Task: HAL-22481
- Approval: HAL-22481, asked for by the maintainer on HAL-22462, who signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:tIaUUULEuTMPMBPe6NJ5kHU99QZay1ULAorlJU9PM0JBCxmJe5kSZJDKdG46wN3R5itfschBLVfydS9hnZkDAA==

## What changes

- `action-steppers.expect-stop`: the stop on a changed `expect` now needs a step that is still
  to do. The first clause gains "and a step is still to do"; one clause and two examples are
  added: when a check's read differs from `expect` and no step is left, the request isn't
  stopped, it ends as succeeded, and the answer lists each step with what it kept.

Before, a request whose `expect` names a field that a check after the last change reads again
always ended as failed with "This changed since the request", because of the change the user had
just made. `github.configure-environment@1` is one: its first and last checks keep the same
fields, and the guided step between them changes the branch policy. That answer listed no step
as `state-changed`, so it kept every kept value while saying the request had failed.

A stop keeps the next step from being sent. With no step left there is nothing to keep back, and
the user approved every step, so the values the checks read may go to the requester. This is the
rule a broken `requires` already follows in `stoppedByChecks`, and core's `checkStepGate` only
compares the checks before a step.

One more case ends differently: a request whose `expect` names a field that only its last check
reads, such as `name` on `github.set-actions-secret@1`. That difference could never keep a step
back; it now ends as succeeded with what the check kept, where it ended as failed with the same
kept values before.

A check that is not the last step still stops the request as before, also when an earlier step
changed the field it reads. A last check that doesn't pass its `changedAfterStart` judgement is
still to do, so a changed `expect` still stops there.

No rule is taken away and no test is changed, skipped or deleted. Four tests are added.

## Why

The user did exactly what the request asked, and the last check confirmed it. Ending that as
failed tells the requester the opposite of what happened.

## Covers

- action-steppers.expect-stop
