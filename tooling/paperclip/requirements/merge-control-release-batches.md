# paperclip.merge-control-release-batches

- Status: active
- Since: unreleased
- Source: HAL-17914 (board instruction via Chief on HAL-17912, 24 Nov: 14 held pull requests re-queued at once waited for the large runners)

When a pass may enqueue more pull requests than there are free merge-queue runner slots less the jobs already waiting for one (at least 1, and 1 when capacity couldn't be read), the plugin shall enqueue only that many, fast-track pull requests and the main-red fix first and always, then the rest in fill order, and shall enqueue no further pull request other than fast-track or the main-red fix until each pull request of that batch has a merge-group run that started on a runner or has left the queue.

## Examples

- Given 14 ready pull requests, 2 of them fast-track, and 4 free merge-queue slots,
  when a pass runs,
  then it enqueues 4 pull requests, both fast-track ones among them.
- Given that batch queued and its merge-group runs still waiting for a runner,
  when a pass runs,
  then it enqueues nothing and logs `RELEASE_WAIT`.
- Given that batch's merge-group runs in progress,
  when a pass runs,
  then it enqueues the next batch.
- Given no more ready pull requests than free slots,
  when a pass runs,
  then every one goes in and no release starts.
