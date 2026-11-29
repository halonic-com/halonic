# Decision: a moved agent counts at its own burn rate on its target seat

- Task: HAL-19354
- Approval: the board supervisor's audit of the live seat mover on HAL-19354 (29 Nov, 08:10 CET), finding 7. Liam approves the change in review on HAL-19354.
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:FeX4y8TqibRARYYfWvaMwJ/1t15bsbxcC25lwTR5yPdjG3pOv3fmNhpf1O8YKYc4KQrHag5t9A+8vy/I7ivhAg==

## What changes

At 08:10 CET on 29 Nov the mover put Nora, a reviewer who burns about 84% of a 5-hour window
an hour, on the Nina seat. Item (f) kept 10% of the window for her, the same as for any agent,
so a fresh seat took her and was full about an hour later.

Item (f) now keeps room for the moving agent's own burn rate over the 30 minutes until the
next reading, when the settings give one and it is more than the 10% headroom. A new setting,
`seatMover.burnPerHour`, holds `key=percent` entries such as `nora=84`; it is empty by default,
so nothing changes until the board enters rates (the supervisor measured Nora at 84). Agents without an entry keep the 10%, and the
agents already sent to the seat in the same pass still count at 10% each. A reviewer's
overflow placement (no seat passes the checklist) is unchanged.

## Tests

`plan-morning-audit.test.ts` gains a test for finding 7: with Nora's burn rate she skips an
empty seat at 40% for a light seat at 20%, and without it she still takes the empty seat. The
test fails on the code before this change. No assertion is removed or changed.

## Covers

- paperclip.seat-mover-checklist
