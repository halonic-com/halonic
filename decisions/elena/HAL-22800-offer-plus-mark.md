# Decision: a setup step can carry a plus in its circle in place of its number

- Task: HAL-22800
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22800 (the look decided as the component's spec in the post-merge design check HAL-22796; the kit plan OK'd by the maintainer on HAL-22801); the reviewer of the pull request signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:T/rdPjKzwE2zqtiFZL3ctc1fgz3YRNqazBaGqznvL8+0JyDOlCorr8oJENlhyyC9UNGPiXHxzp9+tAtPGnm1DQ==

## What changes

`kit.setup-steps` said a step to do has its number in its circle unless its `check` draws it, and
`kit.setup-steps-check` said a checking step shows its number in `running`. A step can now have a
`mark` (the new `kit.setup-steps-mark`): `plus` puts the kit's plus icon in the circle in place of a
number, in the same outline and colours. So the first sentence now says **unless its `check` or its
`mark` draws it**, and the second says the number **or its mark** shows in `running`. A marked step
takes no number, so the steps after it still count from 1. Nothing else changes, and no test of
either requirement changes: a step without a mark is drawn exactly as before.

Get set up's code-folder offer (`first-run.code-folder-offer`) passes the mark, so its lone row
shows a plus instead of "1". The three steps keep their numbers.

## Why

A lone "1" reads as the first step of a list that isn't there: the row is an offer, not step 1 of a
sequence (HAL-22796). The circle keeps its size, outline and colours, so only its content changes.

## Covers

- kit.setup-steps
- kit.setup-steps-check
