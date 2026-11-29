# Decision: the seat mover makes a fallback move off a seat heading for full, and paused or pinned agents don't make a seat taken

- Task: HAL-21372
- Approval: the board's server session asked for this on HAL-21372 after moving two agents by hand on 29 Nov at 02:55 CET; Liam reviews it and signs this note as the CTO
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:tpbdKTSZbYrTnZqNrHbHxCC+t+ic4f7wuCq+GDI0dQ1EErsSM0qBreBck5KM49HdHB60hXVkdDKx4jPIc8YuDg==

## What changes

- An agent that must leave its seat (not for who it sits with), that no seat takes by the checklist or the overflow rules, and whose seat is full, unusable or projected at 95% or more by its next reading, now moves to the seat with the least projected 5-hour use that stays below 100% with it, gives more room than staying and passes every other checklist item. The batch comment calls it a fallback move. Requirement `paperclip.seat-mover-fallback`. Until now such an agent stayed, as `paperclip.seat-mover-checklist` says ("An agent no seat may take stays where it is"); that still holds for an agent no fallback seat takes, and for one whose seat isn't heading for full.
- A paused agent and an agent on the never-move list no longer make a seat taken for a reviewer's empty-seat preference or the load order, and a paused agent is no company for items b and g (a paused reviewer keeps nobody off its seat, a paused never-move agent makes no quiet seat). Requirement `paperclip.seat-mover-idle-company`. A running never-move agent still makes the quiet seat, as item g says.

## Why

At 02:55 CET on 29 Nov a seat with two agents was at 81% and projected at about 99% by 03:20 CET. The mover found no legal target, so the server session moved both agents by hand. The server session also asked that paused and pinned agents not make a seat count as occupied or quiet.

## Tests

- `batch.test.ts`, the property test "a batch never adds a break on a seat it sends agents to, over 500 random states", changes: a move marked as a fallback move is checked against `fallbackRefusal` instead of `targetRefusal`, and a reviewer's company on that move's target is not counted as an added break, as for overflow moves. Every other move and break is checked as before.
- `plan-reviewers.test.ts`: "a reviewer sharing with a paused reviewer leaves for an empty seat" becomes "a reviewer sharing with a paused reviewer stays": a paused reviewer is no company now.
- `plan.test.ts`: in "a reviewer sharing with a pinned agent takes the empty seat before the others spread", the two light agents swap targets (`kim → Rev`, `mara → Busy`), because the pinned agent left on Rev no longer counts in the load order. The reviewer still takes the empty seat first and nobody is stuck.
- No test was skipped or deleted. New tests are in `plan-fallback.test.ts`.

## Covers

- tooling/paperclip/src/seat-mover/
- paperclip.seat-mover-checklist
- paperclip.seat-mover-spread
- paperclip.seat-mover-fallback
- paperclip.seat-mover-idle-company
