# Decision: no "Do it by hand" on a check Halonic has to read on the service

- Task: HAL-20325
- Approval: HAL-20325, the follow-up from the security review of #6723: a team decision for a detail on an approved screen (Noah, with Sofia's agreement on HAL-21335); the reviewer of the pull request signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:ELUSf9RrqRul4ZMQ8A4k9ShfRhCTZjwwUyLaq8x4iRYvo/fDDKKd1/Ac7yEiyDtDw+2hTno9y58zl8zu/zQFAA==

## What changes

A `check` step that names `changedAfterStart`, such as step 2 of `github.set-actions-secret@1`, no longer shows **Do it by hand**, and so no **Mark done by hand**. Every other step keeps both.

The `action-steppers.by-hand` requirement gains one sentence for that exception. The new requirement `action-steppers.changed-check-gate` holds the rule and its tests. No test was weakened, skipped or deleted.

## Why

Since #6723 such a check fails closed when it is marked done by hand: Halonic has to read the time on the service, and a mark by hand reads nothing. The button could only ever bring up "Halonic has to read this on the service, so it can't be marked done by hand. Run the check instead." The check's by-hand guide holds nothing else, so after a failed check it opened by itself to show a button that can't work. The failure line on the step already says what to do, and the run bar offers the check again.

## Covers

- action-steppers.by-hand
