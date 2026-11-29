# Decision: the 5-hour stop counts the use carried to now, and a reserve seat takes nobody new

- Task: HAL-19354
- Approval: the board supervisor's audit of the live seat mover on HAL-19354 (29 Nov, 08:10 CET), findings 4 and 5, which the board asked to treat as bugs against the pre-move checklist. Liam approves the change in review on HAL-19354.
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:rTbeviRy8u+PoZCeA43DoI1ibmyUGr3qxT6MTsbsXnuJedJiOrMKt5YCJ+8WfNVnaq/YetWqXHs5r6wL1nG/BQ==

## What changes

**Finding 4.** At 08:12 CET a seat burning about 58% an hour stood at 94% of its 5-hour
window, and the mover moved nobody off it. Readings come only at :17 and :47, and the mover
compared only the last reading with the 5-hour stop (80%). The projection to the next reading
moved agents only at 95%. Now a seat is at its 5-hour stop when its reading, or its use
carried at its rate up to now (not past a reset), reaches the stop. Targets already counted the
projection to the next reading (item f), which is never lower, so a seat past the stop by this
rule is never a target either.

**Finding 5.** At 08:06 CET the mover sent a slow heavy agent to a seat at 93% of its week.
The board's audit rules of 26 Nov let a reserve seat (88-95%) keep and take slow agents. The
board now asks for item a as written on the task: a target's week is below 88%, unless the
seat is on the reset-fill list or its weekly reset is less than 24 hours away (and below 95%
even then). A slow agent already on a reserve seat still stays there; a fast burner still
leaves it. This applies to checklist targets and to fallback moves alike.

## Tests

The new `plan-morning-audit.test.ts` replays both findings; the two finding tests fail on the
code before this change.

In `plan.test.ts`, the test "a reserve seat (88% of its week) takes a slow agent but never a
fast burner" expected the slow agent to move to the reserve seat. It is now "a reserve seat
(88% of its week) takes neither a slow agent nor a fast burner" and expects both to be listed
as stuck. It keeps its two assertions; no assertion is removed. The requirement's example
for a seat at 89% of its week changes the same way.

## Covers

- paperclip.seat-mover-checklist
