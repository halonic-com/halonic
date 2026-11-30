# When main is broken

Two CI jobs run on the merge base (the commit on `main` a pull request
branched from): `Merge base's tests (no cache)` and the guard job
`Requirements and the requirement guard (merge base's copy)`. Both run on
pull requests only, not in the merge queue, and both are skipped for a
docs-only pull request. Both install with `pnpm install --frozen-lockfile`. If `main`'s own lockfile doesn't
install, or its own tests fail, every pull request would fail there,
including the one that repairs it.

## Main's own results come first

Usually `Merge base's tests (no cache)` installs nothing and runs no test: it
takes the merge base's test results from `main`'s own green run for that
commit, the merge-group run whose shards tested every package before `main`
moved (HAL-17657). It accepts them only from a `push` or `merge_group` run of
`ci.yml` on `main` in this repository whose head commit is that commit, never
from a pull request's run. If the merge base has no such run (its results
expired after a day, say), the newest commit within 20 on `main`'s
first-parent history that has one is the baseline, with a
`baseline-walked-back` warning. Only when none has, or for a pull request into
another branch, does the job test the merge base as described below.

## When main's lockfile doesn't install

Only when the install fails with a pnpm lockfile error
(`ERR_PNPM_*LOCKFILE*` or `OUTDATED_LOCKFILE`), `Merge base's tests (no cache)` walks back
along `main`'s first-parent history, one commit at a time, to the newest
commit that installs. It stops after 20 commits and fails. That commit is the
baseline: its tests run, and the guard installs and compares against exactly
that commit. A `baseline-walked-back` warning names it.

- The baseline is always a commit on `main`. No pull-request code or lockfile
  runs in those jobs, so the trust boundary is unchanged.
- Network and registry errors never trigger the walk-back; they still fail.
- The guard keeps running against a real baseline, and `ci-ok` needs no
  exception.

## Repairing the lockfile

Open a normal pull request that fixes `pnpm-lock.yaml` (usually
`pnpm install --fix-lockfile`). Its own build job installs the repaired
lockfile with `--frozen-lockfile`, so a bad repair still fails.

If no commit within 20 of the merge base installs, the job fails with a
message pointing here. Then the board has to decide on an admin merge of the
repair.

## When main's tests fail

If the merge base installs but its own tests fail, `main` is red. CI on the
push to `main` already fails and reports it. In a pull request,
`Merge base's tests (no cache)` then walks back along `main`'s first-parent history to
the newest commit whose `push` CI run passed, at most 20 commits back from the
merge base. That commit is the baseline: it's installed and its tests run
without a cache, and the guard installs and compares against exactly that
commit. A `baseline-walked-back` warning names it.

When the merge base's own `push` CI run has already failed, the job walks
back before it runs any tests, so it tests every package once instead of
twice and stays inside its time limit (HAL-17600). If that push run is still
running, was cancelled or doesn't exist yet, the merge base is tested first
and the walk-back follows only if its tests fail.

A test that fails because of the date fails on every older commit too, so
walking back can't get past it. So when every failed task is a test task and
every test file failing in it is one the pull request changes, the job keeps
the merge base's results as the baseline and doesn't walk back (HAL-18115). A
notice and the job summary name those files. The build job runs the pull
request's own copy of them, so a change that doesn't fix them is still red. A
failing file the pull request doesn't change still walks back.

- The baseline is still a commit on `main`, found with
  `git rev-list --first-parent` and checked against the `push` runs of
  `ci.yml` on `main`. The lookup only reads, so the trust boundary is
  unchanged.
- The pull request that repairs `main` can pass `ci-ok`, and the guard
  compares it against a green baseline, not against `main`'s red results.
- The guard takes only the test results (and its own code) from the green
  commit. It still compares the pull request's files with the `main` commit
  its merge ref was built on, and leaves out the tests in files `main`
  changed between the two, so it doesn't blame the pull request for what
  `main` changed in between (HAL-7660).
- Every other job still runs the pull request's own code, so a pull request
  that doesn't fix the break stays red in a `Typecheck, lint, test, build (<shard>)`
  job.

If no commit within 20 has a green `push` run, or the green commit's tests
fail when they run again here, the job fails with a message pointing here.
Rerun the job once in case a test was flaky. If it still fails, the board has
to decide on an admin merge of the repair.

Repair `main` with a normal pull request, reviewed and merged like any other.
