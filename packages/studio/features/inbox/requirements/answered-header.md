# inbox.answered-header

- Status: active
- Since: unreleased
- Source: first-run-flow 3.5 (HAL-7985); first-run gap G7 (HAL-22363, HAL-22375)

When you approve or reject an open item in the Inbox, the header over it shall show the done tick in place of the item's mark, and its line shall start with "Approved by you" or "Rejected by you", followed by the run as `inbox.header-avatar` keeps it. Any other answer shall start the line with "Answered by you". The header shall keep saying so while the item stays open after the list no longer has it. This holds on the desktop and on a phone.

## Examples

- Given the step "Approve this reply?" is open, when you approve it, then its header shows the done tick and the line starts with "Approved by you".
- Given the same step, when you reject it, then the line starts with "Rejected by you".
- Given a step not yet answered, then its header shows its pause mark and the line says since when it waits.
