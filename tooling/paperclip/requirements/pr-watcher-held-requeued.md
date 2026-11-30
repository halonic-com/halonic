# paperclip.pr-watcher-held-requeued

- Status: active
- Since: unreleased
- Source: HAL-21771; the PR watcher told HAL-21737 that #7157 was held while it sat at position 2 in the merge queue, after a merge group GitHub had already replaced failed (29 Nov)

When the PR watcher finds a head merge control holds (`paperclip.pr-watcher-held`) on an open pull request that GitHub still has in the merge queue, it shall treat the head as held only when the pull request's queue entry is the merge group whose run failed, and otherwise wake nobody and comment nothing for that hold.

Merge control keeps the failed group's commit with the hold. A hold kept before it did names no group, so a pull request still queued wakes nobody for it.

## Examples

- Given pull request 42 whose head merge control holds after the run of group `eee0e61` failed, and pull request 42 still queued on group `dff980e`,
  when the watcher runs,
  then it comments nothing and wakes nobody.
- Given the same hold, and pull request 42 still queued on group `eee0e61`,
  when the watcher runs,
  then it sets the task to `todo`, comments naming the failed check and the run, and wakes the author.
- Given the same hold, and pull request 42 out of the queue,
  when the watcher runs,
  then it wakes the author as `paperclip.pr-watcher-held` says.
