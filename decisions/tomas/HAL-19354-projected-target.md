# Decision: a target seat counts its projected 5-hour use, and a projection runs to the reset

- Task: HAL-19354
- Approval: the board supervisor's audit of the live seat mover on HAL-19354 (night of 28-29 Nov), findings 1 and 3. Liam approves the change in review on HAL-19354.
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:1xpXRVCBojPshzmCpjPrFFBChoqHx7xDFMxnTGIef8foWuKvu37EBZ0Vjfqpw3EIElH9rIEHs5Um+EUkezoaAw==

## What changes

At 04:56 CET on 29 Nov the mover sent a heavy agent to a seat that read 74% while the heavy
agent already there burned it at about 31% an hour. Forty minutes later the seat was at 92%.
Item (f) only looked at the reading plus the headroom per agent sent there.

Now item (f) counts the seat's 5-hour use projected to its next reading (the same rate and
next-reading time as `paperclip.seat-mover-projection`) when that is higher than its reading.
A seat with no rate counts its reading, as before.

At 05:18 CET the same seat read 91% and its 5-hour window reset 11 minutes later, before its
next reading. The projection then gave no value at all, so the mover saw a seat at 91%, not
one heading past 95% before the reset, and made no fallback move. Now the projection runs to
the reset when the reset comes before the next reading, and gives no value only once the
reset is past (a reset seat counts as empty, see `HAL-19354-reset-since-reading`).

## Tests

The new `plan-night-audit.test.ts` replays the three audit findings. The first two fail on the
code before this change. The third (a paused agent from its agent row is never moved) passes
on it: `main` already never moves a paused agent.

In `projection.test.ts`, the test "projects to the next reading, and not past a 5-hour reset
before it" expected no projection for a window that resets before the next reading. It now
expects the projection to the reset, and gains an assertion that a window whose reset is past
gives none. No assertion is removed.

## Covers

- paperclip.seat-mover-checklist
- paperclip.seat-mover-projection
