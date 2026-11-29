# Decision: a proposal after a request log read is marked as written after reading

- Approval: HAL-19477, the follow-up Liam asked for in his review of #6405 (HAL-19170); the reviewer approves this note in review
- Kind: internal
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:yn6ZgoWSYNKa365UQN0B5+VMAh5hgJI347APF/hfHUpM4c4nj4B0gAw5EPVjnCKjvTeJUF2t4P2020JKcVJaDw==
- Task: HAL-19477

## What changes

- `assistant.build.loaded-page` now also says that a proposal whose result comes after a `read_request_log`
  result with the log's lines is known as written after reading the request log, as one after a page read is
  known as written after reading that page's site. A read without lines doesn't mark.
- The rule adds a mark only. The tools offered, the `read_docs` rule and the named-hosts gate are unchanged.

## Why

A request log holds text a hostile integration can write, so a proposal made after reading it may follow that
text. The person should see that on the proposal card, the same way they see it after a page read.

## Tests

No test is removed or weakened. `loaded-page.test.ts` adds a proposal before and after a read with lines, and
one after a read without lines; `turns.test.ts` and `proposal-card.test.tsx` cover Studio's mark.

## Covers

- assistant.build.loaded-page
