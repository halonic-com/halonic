# paperclip.pr-watcher-run-end-line

- Status: active
- Since: unreleased
- Source: HAL-22581; on HAL-22439 and HAL-19354 (1 Dec) the line Paperclip posted when the author's run failed on a provider limit counted as the author's answer to a change request, and the watcher gave the task back to the reviewer on the same head

When the PR watcher reads a task's comments, it shall skip every comment by an agent whose whole text is a line Paperclip posts when that agent's run ends, "ACP agent reported a terminal limit failure." or "cancelled": such a comment is no answer to a review finding (`paperclip.pr-watcher-answered-review`), doesn't show that the author has seen a finding (`paperclip.pr-watcher-wake`), not the author's newest comment for the hold line, `own review task` or `moved to`, and no comment after a merge.

## Examples

- Given Julian's finding, the watcher's hand-back to the author after it, and then only the author's comment "ACP agent reported a terminal limit failure." or "cancelled",
  when the watcher runs,
  then it leaves the task with its author and wakes nobody.
- Given Julian's finding and, after it, only the author's comment "ACP agent reported a terminal limit failure." or "cancelled",
  when the watcher runs,
  then it leaves the task with its author and wakes the author for the finding.
- Given a merged pull request and the author's comment "PR watcher: more PRs to come" after the merge, followed by the author's comment "cancelled",
  when the watcher runs,
  then it keeps the task open and wakes nobody.
- Given a merged pull request with a green `ci-ok` and, after the merge, only the author's comment "ACP agent reported a terminal limit failure." or a reviewer's comment "cancelled",
  when the watcher runs,
  then it marks the task done.
