# studio-click-test.approval-card-steps

- Status: active
- Since: unreleased
- Source: HAL-19002 (PR 3 of Liam's approved plan, 27 Nov)

The click test shall check approvals and standalone decisions as card steps (`studio-click-test.card-steps`), right after the suggested-task card step. These kinds seed and find their copies as said here rather than on a task of their own and in the chat: the board shall seed both copies of an approval, the Messenger's naming the seeded agent as the one who asks, and the seeded agent shall post both copies of a decision in one of its runs, since Paperclip takes a decision only from an agent's run. An approval's Inbox row says only its type, and the Inbox bundles an agent's open decisions into one row that names the agent, so the step shall open the rows with that type or name, last first, until one shows the copy's title, going back with Back to Inbox from each that doesn't. Each row opened shall count its own wait against the card wait, so the search ends within it however many rows match. Each copy of an approval shall show the payload's own fields, the hire's name and role or the strategy's plan, or the surface fails as `NO_DETAILS`. After each Approve the step shall say yes in the shell's "Approve this?", or fail the surface as `NO_SHELL_CONFIRMATION`. The step shall then read the copy back by its id through the test Paperclip's API: an approval's status and note, or a decision's status and the option picked, with an open decision counting as pending.

The kinds it checks:

1. **Hire approval**: Approve in the Inbox, Reject in the Messenger. Paperclip has the copies `approved` and `rejected`. The chat leaves Request changes out, since it needs a note, and says to choose it in the Inbox.
2. **Strategy approval**: in the Inbox, Request changes opens "What should change?", and its own button sends the note written there. Paperclip has the copy `revision_requested` with that note, and the copy's card, still open in the Inbox, offers no Approve, Reject or Request changes. Whether the Inbox still lists the copy is left to HAL-21336, since the Inbox drops it today. Approve in the Messenger, which leaves Request changes out as above, leaves the copy `approved`.
3. **Decision** with Blue and Green: Blue in the Inbox, Green in the Messenger. Paperclip has each copy `decided` with that option.

A Request changes that sends without opening its field shall fail the surface as `NO_NOTE_FIELD`. A chat that doesn't say Request changes is in the Inbox shall fail it as `NO_NOTE_LINE`, and a chat that offers it anyway as `NOTE_OPTION_IN_CHAT`. A sent-back copy whose card still offers an answer shall fail it as `BUTTONS_AFTER_ANSWER`.

## Examples

- Given two Inbox rows that say "Strategy approval", the last of them step 9's answered card,
  then the strategy step opens it, sees another title, goes back, and opens the other.
- Given Inbox rows that say "Hire an agent" and never show the copy's title,
  then the hire step fails as `NO_ROW` within the card wait, noting "Inbox:".
- Given a strategy approval whose Request changes sends at once,
  then the strategy step fails as `NO_NOTE_FIELD`, noting "Inbox:".
- Given a decision that Paperclip records with Blue for the Messenger's copy,
  then the decision step fails as `WRONG_ANSWER`, noting "Messenger:".
