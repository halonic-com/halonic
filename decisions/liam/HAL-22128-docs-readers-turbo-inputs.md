# Decision: `docs-readers` also checks that each doc is a Turbo input of its readers' tests

- Task: HAL-22128
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22128 (a team choice on CI tooling; the task names this fix and its "Done when" asks for a `tooling/check` test that fails when a `docsReaders` doc isn't a Turbo input)
- Kind: internal
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:pMfGkTXlKnthFS6GqzBIwxyoicqnoXngiwRw4XWHLx8gu/HLlaafLFOd51lCHEs8doI+OTD7ArTKbzV3vQK7DQ==

## What changes

- The requirement `check.docs-readers` gains one case: `docs-readers` fails on a `docsReaders`
  entry whose package has a `test` or `test:…` task in its `turbo.json` that doesn't list
  `$TURBO_ROOT$/<doc>` as an input, or has no such task. Two examples are added.
- `tooling/check/src/rules/docs-readers.ts` implements that case, and
  `tooling/check/src/test/docs-readers.test.ts` covers it.
- New `tooling/check/turbo.json`: the `test` task of `@halonicjs/tooling-check` lists
  `docs/guides/area-owners.md` and `docs/legal/dco-standing-statement.md` as inputs.

## Why

CI runs the selected tests with the Turbo cache on. A docs-only PR selected the readers' tests,
but no task hash included the doc, so the tests replayed from the cache and never ran on the
changed doc (#7279's `apps-host` shard: 12 of 12 cached). The guarded runbook rules, including
the S9 service-token rule, could break on `main` unseen. Checking the inputs keeps the two lists
from drifting.

The requirement only adds a case; no case was removed. No test was weakened or removed.

## Covers

- check.docs-readers
- tooling/check/
