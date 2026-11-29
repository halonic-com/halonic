# paperclip.merge-control-release-batches

- Status: active
- Since: unreleased
- Source: HAL-17914 (board instruction via Chief on HAL-17912, 24 Nov: 14 held pull requests re-queued at once waited for the large runners)

When a pass may enqueue more pull requests than there are free merge-queue runner slots less the jobs already waiting for one (at least 1, and 1 when capacity couldn't be read), the plugin shall enqueue only that many, fast-track pull requests and the main-red fix first and always, then the rest in fill order, and shall enqueue no further pull request other than fast-track or the main-red fix until each pull request of that batch has left the queue or its current merge group has a job on the merge-queue runner label that is running or finished. A hosted job running does not start a group. When the pass could not read the groups' jobs, a group counts as started once any of its runs is running or finished.

## Examples

- Given 14 ready pull requests, 2 of them fast-track, and 4 free merge-queue slots,
  when a pass runs,
  then it enqueues 4 pull requests, both fast-track ones among them.
- Given that batch queued and its merge-group runs still waiting for a runner,
  when a pass runs,
  then it enqueues nothing and logs `RELEASE_WAIT`.
- Given that batch's merge groups with only hosted jobs running and their large-runner jobs queued,
  when a pass runs,
  then it enqueues nothing.
- Given a large-runner job of each of that batch's merge groups running,
  when a pass runs,
  then it enqueues the next batch.
- Given no more ready pull requests than free slots,
  when a pass runs,
  then every one goes in and no release starts.

## Limits

- This rule narrows `paperclip.merge-control-fill-order`: the queue still fills in that order, but a pass stops short of the fill target when a batch is cut.
