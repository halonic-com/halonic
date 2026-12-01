# Decision: one empty line, not two, after the first win in a one-pane Inbox

- Approval: HAL-22732 (words and a11y check of 1 Dec on HAL-22729, finding 1); Liam signs this note with the pull request
- Kind: user-visible
- Task: HAL-22732

## What changes

`inbox.answered-view-close-one-pane`: with one pane at a time, when an answered view's **Close** shows
its source's `afterClose` view under the Needs you list, the list no longer shows its own empty line
"Nothing is waiting for you." over it. The view's own line, such as "Nothing needs you right now."
with **Run again**, stands alone.

## Why

Both lines said the same thing in different words, one right under the other, and a screen reader
read both. The `afterClose` view already says nothing waits and what to do next.

## Covers

- inbox.answered-view-close-one-pane
