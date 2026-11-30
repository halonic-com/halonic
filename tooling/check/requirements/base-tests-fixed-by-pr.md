# check.base-tests-fixed-by-pr

- Status: active
- Since: unreleased
- Source: HAL-18115

When the merge base's tests fail in CI's "Merge base's tests (no cache)" job, and every failed Turbo task is a test task whose failing test files the pull request itself changes, the job shall keep the merge base's results as the baseline, skip the walk-back to an older commit, and name those files in a notice and the job summary, so a pull request that fixes a test failing on every older commit (one that depends on the date, say) can pass.

## Examples

- Given a merge base where `tooling/paperclip/src/plugin/scheduled.test.ts` fails, and a pull request that changes that file,
  when the merge base's tests fail,
  then the job doesn't walk back, passes, and its summary names the file.
- Given a merge base where a test file fails that the pull request doesn't change,
  when the merge base's tests fail,
  then the job walks back as before, and fails when no green commit is found.
- Given a failed task that isn't a test task, a failed test task without a result file, or no Turbo run summary,
  when the merge base's tests fail,
  then the job walks back as before.
