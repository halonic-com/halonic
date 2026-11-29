# Decision: the click test's verdict step rejects one item with a reason

- Approval: HAL-21593 (Paperclip task, carried over from the review of pull request 7105, HAL-20649)
- Kind: internal

Since pull request 7105, a Paperclip item verdict card asks for a reason when an item is
rejected, so the click test's `card-verdicts` step no longer has to leave Reject out. On each
surface it now rejects one item, writes the reason in the field Reject shows, and expects
Paperclip to keep that reason with the item. The step's requirement says so, and names the
new failure `NO_REASON_FIELD` for a Reject that shows no field. Nothing is weakened: the verdict
step's tests grow from four to seven.

## Covers

- studio-click-test.list-card-steps
