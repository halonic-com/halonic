# Decision: the merge base's tests don't walk back from failures the pull request fixes

- Task: HAL-18115
- Approval: HAL-18115 (follow-up from HAL-18064, #5893); Liam reviews it and signs this note as the CTO
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:9wk6TvlC+m18lz5XOEUHqIpUd5O6JKF5MtpFoed7W5WrCYcnIDF259wyoBT15TueQ5Y7D4ykpt/luBY9ciEVCw==

## What changes

In `.github/workflows/ci.yml`, `base-tests` ("Merge base's tests (no cache)") runs the merge
base's tests with `--summarize`, and a new step runs between those tests and the walk-back. When
the tests failed, it reads Turbo's run summary. If every failed task is a `test` task, each has a
Vitest result file, and every test file that failed in it is one the pull request changes
(`git diff --name-only <merge base> <merge ref>`), it keeps the merge base's results as the
baseline, skips the walk-back, and names the files in a notice and the job summary. Anything else
walks back exactly as before.

`tooling/check` gets the requirement `check.base-tests-fixed-by-pr` and
`ci-base-tests-fixed-by-pr.test.ts`, which runs the step's script on fixture checkouts with a
stand-in `git`. `docs/guides/broken-main.md` describes it.

## Why

On #5893 (base `release/0.1.3`, 25 Nov) the merge base's `scheduled.test.ts` failed because of the
date. Every older commit had the same test and failed the same way, so the walk-back couldn't
recover, `ci-ok` stayed red on the pull request that fixed that test, and the repair needed an
admin merge (HAL-18100). Rerunning or walking further back can't help with such a test.

No check is loosened: the build job runs the pull request's own copy of those tests, so a change
that doesn't fix them is still red there. The guard counts a failed test in the baseline as run,
so it still compares every test. A failing file the pull request doesn't touch still walks back
and fails the job when no green commit is found.

## Covers

- .github/
- tooling/check/
- docs/guides/broken-main.md
