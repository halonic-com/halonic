# Decision: three Studio lines follow the microcopy rules

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21716 (from the words check on HAL-21714; the words are decided there, no further words check needed)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:FErBbYgjzTrXgHp/jZ08d9Cr87OBE/AwAGv2RVNWM1k/hzy1nUAgmWJ6NH9wAp6FLYLf8B3uDSaIdsNbKza2DA==

## What changes

- The line a page shows while the first sandbox check hasn't answered reads
  "The engine is still starting…" instead of "The agent host is still starting…".
- When Code's **Changed** chip can't read the files to review, the column says
  "Couldn't read the changes to review." instead of "Can't read the changes to review.".
- Create version's tests line, when every test passed, reads "All 3 tests pass", or
  "The test passes" for one, instead of "3/3 tests pass".

The requirements that quote these lines change their quoted words and examples, and
`source-control.create-version-tests` names the one-test wording. When each line shows
and what it does stay the same.

Tests changed: none weakened. The tests that compare the strings now compare the new
ones; no test or `expect` was removed, and one test was added for "The test passes".

## Why

- "Agent host" never shows in Studio; the background program is "the engine"
  (microcopy 1.2, E1, G2).
- "Couldn't" is for a try that failed (1.1); "Can't" is for what Studio can't do yet (1.5).
- The fail line beside it says "1 of 3 tests fail" and Workflows' Tests says
  "All 4 tests passed": one shape, no slash.

## Covers

- agents.chat.sandbox
- files.code-list-changed-chip
- routines.page.cant-run
- runs.sandbox-cant-run
- source-control.create-version-tests
- workflows.page.cant-run
