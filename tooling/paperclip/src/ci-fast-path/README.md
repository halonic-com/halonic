# CI fast-path patterns (`paperclip.ci-fast-path`)

Halonic made three changes to its CI to get pull requests merged sooner (merge-time report on HAL-17891). None of them is specific to halonic, so this module lets any repository turn them on one at a time and checks that its workflow is wired correctly (HAL-17911):

| Pattern | What it saves | Halonic's change |
| --- | --- | --- |
| `earlyChecks` | Checks that only read files, such as an unsigned decision note, fail at about 2 minutes instead of about 14. | HAL-17892, #5801 |
| `signatureReuse` | A push that only signs a note reuses the previous head's run instead of running the build and tests again. | HAL-17896, #5807 |
| `queueShards` | Merge groups and pushes build in fewer, larger shards. Most of their tasks are cache hits, so many small shards spend most of their time waiting for a runner slot. | HAL-17908, #5844 |

## Turning it on

Add `.github/ci-fast-path.json`. Each section turns on one pattern, and a pattern whose section is missing is off. Unknown keys are an error, so a typo can't turn a pattern off without anyone noticing. Halonic's own file is [`.github/ci-fast-path.json`](../../../../.github/ci-fast-path.json).

```json
{
  "workflow": ".github/workflows/ci.yml",
  "jobs": { "changes": "changes", "ciOk": "ci-ok", "failFast": "fail-fast" },
  "earlyChecks": { "job": "files", "command": "node \"$BASE_DIR/scripts/check-files.mjs\"" },
  "signatureReuse": {
    "job": "signature-reuse",
    "note": "decisions/{headRef}.md",
    "line": "^- Signature: ",
    "skips": ["build"],
    "mayFail": ["files", "guard"]
  },
  "queueShards": { "job": "build", "pullRequestList": "BUILD_SHARDS", "queueList": "QUEUE_BUILD_SHARDS" }
}
```

- `jobs.changes`: the job every other job waits for.
- `jobs.ciOk`: the one required check, which needs every other job.
- `jobs.failFast`: optional. The job that cancels a run after the first failure.
- `workflow`: defaults to `.github/workflows/ci.yml`. It must stay inside the repository: an absolute path or a `..` part is an error.
- `queueShards.job`: defaults to `build`.

## Checking it

```sh
pnpm exec node tooling/paperclip/src/cli/ci-fast-path.ts [repo folder]
```

The command prints `off`, `wired` or `missing` for each pattern. For a missing pattern it also prints each missing piece and the YAML to add. It exits with 1 when something is missing or the file is wrong. A repository can run it in CI so that later workflow edits keep each pattern wired.

An agent gets the same report without a checkout from the Agent tools plugin's `ci_fast_path` tool, which reads both files from GitHub: `repo` is one of the plugin's repositories and `ref` a branch or commit (`main` by default).

## The reuse step

`signature-reuse.ts` in this folder works out which run a signature-only push reuses. It imports only Node, so a repository copies the one file to `.github/ci/signature-reuse.ts` and runs it with Node 24 from the reuse job; the `signatureReuse` snippet does that and fills in its settings:

- `REUSE_NOTE` and `REUSE_LINE`: `note` and `line` from the opt-in file.
- `REUSE_CI_OK`: the run's name for `jobs.ciOk`. A run without it (a draft's light run, say) is never reused.
- `REUSE_MAY_FAIL`: the run's names for the fail-fast job and the `mayFail` jobs, one per line.
- `REUSE_ARTIFACTS`: optional, one per line. Artifacts the reused run must still have, such as its test results.

It answers `run=<id>` only for one commit on top of the previous head that changes only the note's matching lines, when the previous head's newest completed run passed apart from those jobs. When that run was itself a reuse, it answers the run that holds the results. Anything else, a GitHub error included, is a full run, and the step never fails. Halonic's own `infra/ci-runner/signature-reuse.mjs` also checks its merge base's test archive, so halonic keeps it for now.

## What "wired" means

The rules are the ones halonic's `tooling/check` wiring tests check its own `ci.yml` against.

- **earlyChecks**:
  - The job needs only `jobs.changes`.
  - It checks out the merge ref's first parent (`HEAD^1`, the base commit it was built on) and runs `command` from the pull request's checkout, with the base's checkout at `$BASE_DIR`. Only the base's code runs; the pull request's files are only read. So `command` must name `$BASE_DIR`: one that runs a script from the pull request's checkout is missing.
  - `ci-ok` needs the job.
  - The fail-fast job ignores a failure of this job, so reviewers still get the test results on a pull request whose note isn't signed yet.
- **signatureReuse**:
  - The job has a `run` output: the id of the run to reuse, or empty.
  - `ci-ok` and `jobs.changes` both need the job, and `jobs.changes` runs with `!cancelled()`.
  - Every job in `skips` has `needs.<job>.outputs.run == ''` or `needs.<changes>.outputs.reuse == ''` in its `if`.
  - The fail-fast job ignores every job in `mayFail` (the note's own checks). The reused run must have finished those jobs.
  - The step that works out which run to reuse is [the reuse step](#the-reuse-step).
- **queueShards**:
  - The queue list has at least one shard and fewer than the pull-request list. Both are workflow `env` blocks with one shard per line, written as `<name> <package selectors>`.
  - The build job's `shard` matrix picks its list with `github.event_name == 'pull_request'` and names every shard of both lists.
  - A step writes the queue list into the pull-request list's variable outside a pull request.
  - Whether both lists cover the same packages depends on the repository's package manager, so the repository checks that itself. Halonic does it in the build job's first shard.

## Limits

- The workflow is read as text, the way the wiring tests read it: jobs at two spaces under `jobs:`, their fields at four, and a block list at two spaces under the top-level `env:`.
- The snippets pin actions by tag. A repository that pins actions by sha, as halonic does, has to swap in its own pins.
