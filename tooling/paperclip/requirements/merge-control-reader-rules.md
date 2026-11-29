# paperclip.merge-control-reader-rules

- Status: active
- Since: unreleased
- Source: HAL-18029, from HAL-17909 (#5851) and the board supervisor's sweep of the live Merger (25 Nov 02:35 Spain time); Chief on HAL-17912 (25 Nov: a refused enqueue counts as "gate disagrees with GitHub")

Merge control's rules that live in the facts reader, the merge-control job and the write client. The 60-second pass cadence isn't one of them until HAL-17904 decides to keep the 60-second trial.

When a pass reads a GitHub GET that it read less than 90 seconds before, the plugin shall serve that answer from its cache without asking GitHub, as `paperclip.merge-control-api-budget` requires and the board supervisor's GitHub helper does.

When merge control reruns a ruleset-required workflow run for a flake, the plugin shall send the REST call `POST /repos/{owner}/{repo}/actions/runs/{id}/rerun-failed-jobs` (or `/rerun`) through the write client on the merge queue token, never through the read client, once per head.

When a `ci-ok (label added, nothing to run)` check run's workflow run was created at or after the newest green `ci-ok` run, the same second included, the plugin shall treat `ci-ok` as `label-noop`, not passed.

If GitHub answers an enqueue with a refusal, then the plugin shall leave that pull request out of the pass line's `added`, name it in an `enqueueFailed=#<number>(<reason>)` field after `added`, with the reason `ci-ok expected`, `Guard notes failed` or the first 60 characters of GitHub's reason, count the refused enqueues in the pass summary, log one alert per pull request and head, and not enqueue it again on that head until a later pass reads its checks changed.

## Examples

- Given a pass that read the runs lists,
  when the next pass runs 60 seconds later,
  then those GETs aren't sent.
- Given an approved fast-track pull request whose merge base's tests were cancelled,
  when the pass acts,
  then the only request is a POST to `…/actions/runs/<id>/rerun-failed-jobs` on `api.github.com`.
- Given a green `ci-ok` run and a label run created in the same second,
  when a pass runs,
  then it isn't enqueued; given the label run a second earlier, it is.
- Given GitHub answers the enqueue of #3 with "Required status check "ci-ok" is expected",
  when the pass ends,
  then its line says `added=- enqueueFailed=#3(ci-ok expected)` and the summary `enqueues GitHub refused: 1 (#3)`.
- Given #3 was refused and its head and checks are unchanged,
  when the next pass runs,
  then no enqueue is sent and no second alert is logged; once its checks change it is tried again, and a refusal on the same head still doesn't alert again.
- Given an enqueue that timed out without GitHub's answer,
  when the pass ends,
  then it isn't a refusal and the next pass tries again.
