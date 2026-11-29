# Decision: a sign-in that didn't finish says "Sign in again."

- Task: HAL-21717
- Approval: HAL-21717, from the words check on HAL-21714: a team decision by the microcopy rules of HAL-751 (Sofia's check, Noah's change); the reviewer of the pull request signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:WbY80tZYzQJrCefirDuJyHyV+Bp71IT/5psVs09jsV8Z/Xb+vOqeazGf2n8O3KuOozs7xvVdU7NQoZq9xdSxCA==

## What changes

When a sign-in didn't finish, its row said "That sign-in didn't finish. Try again." It now says "That sign-in didn't finish. Sign in again."

The `kit.sign-in-prompt` requirement quotes the line, so its text changes with it. The kit's and the shell's tests expect the new line. No test was weakened, skipped or deleted.

## Why

The row's button is **Sign in**. The microcopy rules say a line that tells the user to "try again" has a button with that name; this row has none, so the line now names the button it does have. **Try again** stays where the band has that button: "Couldn't check your sign-ins."

## Covers

- kit.sign-in-prompt
