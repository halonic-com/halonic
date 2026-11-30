# paperclip.ci-fast-path-tool

- Status: active
- Since: unreleased
- Source: HAL-17911, the second pull request, with the review findings on the first (#7248)

When an agent calls `ci_fast_path` for one of the plugin's repositories at a branch or commit, the plugin shall read that repository's `.github/ci-fast-path.json` and the workflow it names through GitHub's contents API and answer the same report as the CI fast-path check, or "not opted in" when the file is missing; it shall refuse a repository the plugin doesn't watch and a ref with `..` before any request. When a repository's reuse job runs the shared `signature-reuse.ts`, the step shall answer the run to reuse only when the push is one commit on top of the previous head that changes only the configured note and only lines matching the configured pattern, the previous head's newest completed run has the configured `ci-ok` job and every other job passed or skipped apart from the ones that may fail, and the reused run still has every configured artifact; a reuse of a reuse shall answer the run that holds the results; anything else, a GitHub error included, shall answer a full run without failing the job. The signature-only reuse shall have a snippet like the other two patterns. The early file checks shall be missing when their command doesn't run code under `$BASE_DIR`, and an opt-in file whose `workflow` leaves the repository (absolute, or with a `..` part) shall be an error.

## Examples

- Given halonic's opt-in file and `ci.yml` on GitHub,
  when an agent calls `ci_fast_path`,
  then all three patterns are wired.
- Given a push that adds one signature line to the note on top of a run whose only failures are the note's checks,
  when the step runs,
  then it writes `run=<that run>` to its output.
- Given a push that changes another line of the note,
  when the step runs,
  then it answers a full run.
- Given an early command `node scripts/check-files.mjs`,
  when the early checks are checked,
  then they are missing and the line names `$BASE_DIR`.
- Given an opt-in file with `"workflow": "../other/ci.yml"`,
  when it is read,
  then the check fails on that path.
