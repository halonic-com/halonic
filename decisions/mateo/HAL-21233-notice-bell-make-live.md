# Decision: the Notices bell click step runs before Changes turns history on

- Task: HAL-21233
- Approval: Liam signs this note as the CTO; Nora named this way in her review of #7311
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:ZIcrvu4Xmy4cUZJ8EqcQIGFVsasjw4MnYIhinmTZ8WQ8wL1/oZ33XGoRF/tHID+CGUy47VciT58USs5Eoc8QAQ==

## What changes

- `studio-click-test.chips-bell-look`: the step that makes a routine's run fail and reads its
  Notices row runs just before the Changes plain lists step, no longer last of all.
- `notice-bell.test.ts`: the "runs last" test now checks that the step comes just before
  `changes-plain-lists`.
- `file-review.test.ts`: the file tab's review bar step, which came right before the notice bell's
  step, is now last, and its order test says so.
- The README's step table moves the step from 71 to 62 and renumbers steps 62 to 70.

## Why

The Changes plain lists step presses Turn on history, which runs `git init` and makes no version.
After it, Run now on Weekly report asks to make the routine live first, and the version Make live
and run makes holds only the routine's file. Run now's run reads the whole workspace at the newest
version (`app.runs-read-latest-version`), so it finds no workflow, no Reporter and no test model
script, and can't start. The click test is red on `main` on this step since run 46390425202
(`RUN_NOT_STARTED`). Before history is on, Run now starts the run from the saved files, seeded
script included.

The other way, a first version of the whole demo from Changes, would also have to answer the
"Who should versions be from?" dialog on the runner and leave the failing reply in the demo's
history. It has more moving parts the fake studio can't show.

## Tests

No test was skipped or weakened. The order test keeps checking the step's place, its requirements
and what it needs; only the place changed.

## Covers

- packages/testing/studio-click-test/
- studio-click-test.chips-bell-look
