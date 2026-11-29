# Decision: the seat mover's fallback move lets a reviewer join another reviewer

- Task: HAL-21737
- Approval: the server session's follow-up to HAL-21372 on HAL-21737 (29 Nov). Liam approves the change in review on HAL-21737.
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:OOJ9TNSYEPAlr/4zlSrb+RchDCfK3yY/0qzKMBExUSE6lfgp4zGdmThu6kF6FBWyKZpj6gMYPv49p11Ea9X4Dg==

## What changes

At 08:20 CET on 29 Nov Nora, a reviewer, stayed on a seat heading for 100%: no seat passed the
checklist or the overflow rules, and the fallback move (HAL-21372) still refused every seat with
another reviewer on it, so it found no target either.

When no seat passes the checklist or the overflow rules and a reviewer must leave a seat heading
for full, the fallback move now takes the seat with the most projected 5-hour room even with
another reviewer on it. Excluded seats (Admin and the others in `seatMover.excludedSeats`), the
paid API and every other checklist item still hold, and the batch comment still calls it a
fallback move. Nobody but a reviewer joins a reviewer's seat this way. The reviewer already on
the seat isn't listed as stuck in that pass; the next pass handles the shared seat as usual.

## Requirements

- `paperclip.seat-mover-fallback`: the reviewer may now sit with another reviewer in a fallback
  move; two examples added (a reviewer moves beside another reviewer, a light agent still doesn't).
- `paperclip.seat-mover-reviewer-overflow`: the example "a reviewer on a full seat and only a seat
  with another reviewer on it is stuck" now says it takes no overflow seat and goes there only as
  a fallback move.

## Tests

`plan-fallback.test.ts` gains two tests: the reviewer moves to the seat with the most room when
every seat breaks the rules, and a light agent still never joins a reviewer's seat. The first
fails on the code before this change.

`plan-overflow.test.ts`: the test "never joins another reviewer: with only that seat left, it is
stuck" changes its assertion to match the new rule: the overflow rules still refuse that seat
(`overflow` is unset) and the reviewer moves there as a fallback move.

## Covers

- paperclip.seat-mover-fallback
- paperclip.seat-mover-reviewer-overflow
