# Decision: the seat mover moves a reviewer off a full seat even without a checklist seat, and acts on the projected 5-hour use

- Task: HAL-21372
- Approval: the board's server session asked for this change on HAL-21372 after moving a reviewer by hand three times on 28 and 29 Nov; Liam reviews it and signs this note as the CTO
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:CeMds1/fh+ghPTxmnokjDHMFyfan+ZuymXAl5+1cPAEWhI6hz6Qf4IapoV25UrCcjEBb4Zc5TqtIM+7+InXcAg==

## What changes

- A reviewer that must leave a full seat (quota failure, parked runs, its week, the general 5-hour stop of 80%, its projection, or a seat nobody may use) and that no seat takes by the checklist now moves to the emptiest seat the overflow rules allow: below 80%, not projected full, not an excluded seat (Admin and the others the board lists in `excludedSeats`), not the paid API, and no reviewer on it. There it may sit with light and heavy agents. Requirement `paperclip.seat-mover-reviewer-overflow`. Until now such a reviewer stayed on the full seat and its runs went to the paid overflow, which `paperclip.seat-mover-checklist` describes as "An agent no seat may take stays where it is"; that sentence still holds for every other agent and for a reviewer no overflow seat takes.
- The seat mover keeps each seat's last two readings and moves an agent off a seat whose 5-hour use is projected at or past 95% by its next reading, and sends nobody to such a seat. Requirement `paperclip.seat-mover-projection`.

## Why

On 28 Nov at 20:53 CET a reviewer sat alone on a seat at 100% of its 5-hour window because no seat passed the checklist for a reviewer. On 29 Nov at 01:05 and 01:55 CET two seats rose from below 50% to full within one reading interval (six parallel reviews), and the mover only looked at the last reading. Each time the server session had to move the reviewer by hand.

## Tests

The property test in `batch.test.ts` ("a batch never adds a break on a seat it sends agents to, over 500 random states") changes: a move the plan marks as an overflow move is checked against `targetRefusal` with the overflow rules, and the reviewer's company on that move's target is not counted as an added break. Every other move is still checked against the full checklist, and every other break still fails the test. No test was skipped or deleted. New tests: `plan-overflow.test.ts` (overflow move, a checklist seat first, never with another reviewer, no overflow past only the reviewer's own stop) and `projection.test.ts` (rate, window start, no trend, reset before the next reading, history, projected move, one agent per projection, a projected-full seat takes nobody).

## Covers

- tooling/paperclip/src/seat-mover/
- paperclip.seat-mover-checklist
- paperclip.seat-mover-reviewer-overflow
- paperclip.seat-mover-projection
