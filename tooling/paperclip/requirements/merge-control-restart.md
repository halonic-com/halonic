# paperclip.merge-control-restart

- Status: active
- Since: unreleased
- Source: HAL-18132 item 7; Chief on HAL-17912 (25 Nov 08:21 UTC), after Paperclip was recreated from 08:13 to 08:19 UTC: a restart that cuts a pass short after it acted and before it saved its state must not make the next pass act again

The merge control pass shall record each review task, new-head wake and shadow diff comment under a key of its kind, pull request and head (`<kind>:<pr>:<head>`; the diff's day for the diff) in the plugin state before it sends it. Merge control's own GitHub comments, which `commentOnce` keeps in the pass state, are outside this requirement; a later item covers them.

The merge control pass shall look for that key on the target before it sends the step: a comment carrying the key's marker among the task's newest 50, or a task created with the key as its origin that is still open. A found task that is done or cancelled is never reused: the pass creates a new one.

If the merge control pass finds the key on the target, then it shall send no second comment or task, and shall only ask Paperclip for the wake again under the same idempotency key.

The merge control pass shall decide enqueues and dequeues from GitHub's queue in the snapshot it reads, so a pull request already in the queue is not enqueued again after a restart that lost the state.

When a new worker's first merge control pass that reads the company's state finds a last pass in it, the pass shall log `resumed after restart (last pass <time>)` once, with the time in UTC, and then run from the stored state with a fresh snapshot.

## Examples

- Given a pass that made a review task and then lost its state save,
  when the next pass runs from the old state,
  then it finds the task by its origin and makes no second one.
- Given a pass that woke a review task on a new head and threw before its state save,
  when the next pass runs,
  then it finds the key's marker in the task's comments and posts no second comment.
- Given a review task a close step closed when its ask went away,
  when the ask comes back on the same head,
  then the pass creates a new open task and wakes it.
- Given a pass that woke a review task and then lost its state save,
  when the next pass finds the earlier attempt,
  then it asks for the wake again under the first attempt's idempotency key.
- Given a new-head comment that failed to post,
  when the next pass runs,
  then it posts the comment and wakes the task.
- Given a restart that lost the state of a pass that enqueued #5,
  when the next pass reads #5 in the queue,
  then it doesn't enqueue #5 again.
- Given stored state from a pass at 08:12 UTC,
  when the restarted worker runs two passes,
  then the first logs `resumed after restart (last pass 2026-11-25T08:12:00.000Z)` and the second doesn't.
- Given a restarted worker whose first pass fails to read the state,
  when its next passes run,
  then the first of them logs the resume line, once.
