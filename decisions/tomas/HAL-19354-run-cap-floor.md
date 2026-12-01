# Decision: a run cap below the board's range stays on an excluded or paid-API seat

- Task: HAL-19354
- Approval: Julian's [minor] finding on #7440 (a cap below the range was still raised to the
  range's bottom on an excluded or paid-API seat). Nora reviews the change on HAL-19354; Liam
  signs this note.
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:s2Y2MqONdgrMGdTA3oKFNf1xtRqVpNPUQLPVyguSPc0CA2NqEtGwFcB4ueC1pvhR+d2RvSGZ8m8viJNFJwvTBA==

## What changes

`paperclip.seat-mover-run-caps` now says what the code does since #7440 and this PR:

- a cap outside the range still goes back into it, except that a cap below the range stays on an
  excluded seat or the paid API;
- the raise by one applies only on a seat that is neither excluded nor the paid API (the rule
  #7440 added to the code but not to the requirement);
- one new example: with `tomas=4-8`, cap 2 on such a seat stays 2, and cap 10 on the paid API
  becomes 8.

The README's run-cap paragraph gains the same exception.

## Why

The board's excluded seats and the paid API are seats no agent should spend more on. Raising a cap
there, even up to the range's bottom, sends more runs to a seat the mover is trying to empty. A
cap above the range still comes down, because that only lowers spend there.

## Tests

`run-caps.test.ts` gains one test inside `verifies("paperclip.seat-mover-run-caps")`: cap 2 stays
on an excluded seat and on the paid API, and cap 10 on the paid API becomes 8. It fails on the
old code (2 → 4). No test or assertion is removed.

## Covers

- paperclip.seat-mover-run-caps
