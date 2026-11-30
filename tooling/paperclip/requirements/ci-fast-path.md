# paperclip.ci-fast-path

- Status: active
- Since: unreleased
- Source: HAL-17911 (from the merge-time report on HAL-17891); the patterns are HAL-17892, HAL-17896 and HAL-17908

When a repository has a `.github/ci-fast-path.json`, the CI fast-path check shall read that file and report each pattern as `off` when its section is missing, `wired` when the workflow the file names does everything the pattern needs, or `missing` with one line per missing piece and, for the early file checks and the merge-group shards, the YAML to add. The early file checks are wired when their job needs only the changes job, checks out the merge ref's first parent and runs the configured command there, `ci-ok` needs the job, and the fail-fast job ignores its failure. The signature-only reuse is wired when its job answers a `run` output, `ci-ok` and the changes job need it, the changes job runs with `!cancelled()`, every job it skips tests the reuse answer in its `if`, and the fail-fast job ignores every job that may fail. The merge-group shards are wired when the queue list has fewer shards than the pull-request list and at least one, the build matrix picks its list by the event and lists every shard, and a step points the pull-request list at the queue list outside a pull request. A file that isn't JSON, has an unknown key or a wrong value makes the check fail, naming each error.

## Examples

- Given halonic's own `.github/ci-fast-path.json` and `ci.yml`,
  when the check runs,
  then all three patterns are wired.
- Given a workflow built from the early job's and the shards' snippets,
  when the check runs,
  then both patterns are wired.
- Given an early job that also needs the build job,
  when the check runs,
  then that pattern is missing, the line names its needs, and the snippet is shown.
- Given a fail-fast job whose ignored list leaves out the full guard,
  when the reuse is checked,
  then it is missing and names the guard's job name.
- Given a queue list with as many shards as the pull-request list,
  when the shards are checked,
  then that pattern is missing.
- Given an opt-in file with the key `earlyCheck`,
  when it is read,
  then the check fails on the unknown key instead of turning the pattern off.
