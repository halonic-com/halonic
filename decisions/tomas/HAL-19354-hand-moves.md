# Decision: the seat mover doesn't reverse hand moves

- Task: HAL-19354
- Approval: the board's scope on HAL-19354 of 30 Nov ("no reversing hand moves"), after the board supervisor's audits found the mover undoing the board's own seat moves. Liam approves the change in review on HAL-19354.
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:mEGzqoh0g/1eFpHKRLrXyqjAZ/wJ2l9/kZJVlVbljYxG/b5UoFOgQUUZB9NEIaOgsFth954QALbmxQVvtrn7Cw==

## What changes

The mover only remembered its own moves, so a seat move made by hand looked like any other
seating. If the move left a checklist break on purpose (a heavy agent beside a reviewer, a third
heavy agent), the next pass moved one of the agents again.

Now the job keeps each agent's seat from the last pass. An agent on another seat, that the mover
didn't send there, was moved by hand: the job notes it as a move, with the same two-hour cooldown
as its own moves. The agents already on the seat it landed on get the same cooldown, so the
mover doesn't undo the arrangement by moving them instead. Within the cooldown only a full seat
or parked runs move any of them, as before. The landed-on agents don't count as arrivals for the
seat's headroom, since they didn't arrive.

## Tests

`pass.test.ts` gains one test: a hand move onto a reviewer's seat moves nobody, the same seating
without the earlier pass does move someone, and a full seat still moves the hand-moved agent. It
fails on the code before this change. No test or assertion is removed.

## Covers

- paperclip.seat-mover-job
