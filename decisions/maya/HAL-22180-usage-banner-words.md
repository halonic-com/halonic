# Decision: usage banner says "of your plan's {unit}"

- Task: HAL-22180
- Approval: HAL-22180, from the words check HAL-22178; Liam signs
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:S9LTHRdPwEbdFu+jNfTyBHWbAs6S6uEuasteurfl7mnNHbJuGvjV1essrMetwyQQNqmIGoZiFs1rcem73T8bDg==

## What changes

The usage banner title changes from "You've used 85% of your usage" to "You've used 85% of
your plan's usage" (and "of your plan's agent time"). The requirement `account-menu.usage-banner`
rule, examples and the matching tests are updated. No test was weakened or skipped.

## Why

With the cost unit named "usage", the old sentence went in a circle and did not say what the
limit is. "Your plan's" names the limit and reads well for both units.

## Covers

- account-menu.usage-banner
- packages/studio/features/account-menu/src/ui/usage-banner.test.tsx
