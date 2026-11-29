# inbox.sent-back-row

- Status: active
- Since: unreleased
- Source: the board's ask on HAL-18861, acceptance item 7 on HAL-19002 (an approval sent back for changes stays in the Inbox); task HAL-21336; row wording "Waiting on _agent_" decided by the team on HAL-21336 (Chief, 29 Nov 2026); plan approved by Liam on HAL-21506

While an `AgentMessaging` item is answered and its source marks it sent back to whoever asked (`sentBack`, `ports.agent-messaging-sent-back`), such as a Paperclip approval sent back with Request changes, the Inbox shall keep its row in the list where it was, as a row of its own, instead of letting it go as an answered row does (`inbox.final-state`): its title muted and its line "Waiting on _name_", with the name of whoever asked, or "Waiting on the agent" when the source names no one. The row shall leave the Needs you count, the new count and the open item's place. A click on it shall open its card, answered, with none of its options, such as Approve, Reject or Request changes, and no reply field. The Inbox shall tell such an item only by `sentBack`, never by the id of the option it was answered with. When the asker puts the item again, its row shall wait and count as any open item's; when it ends, its row shall show its final state and go (`inbox.final-state`).

## Examples

- Given Chief's approval "Strategy approval", open and counted ("1 waiting"),
  when the person sends it back with Request changes,
  then its row stays where it was, muted, with "Waiting on Chief", Needs you counts none waiting, and 4 seconds later the row is still there.
- Given that row,
  when the person clicks it,
  then its card opens with no Approve, Reject or Request changes.
- Given that row,
  when Chief resubmits the approval,
  then the row is an open item's again and Needs you says "1 waiting".
- Given that row,
  when the approval is approved in Paperclip at 10:00,
  then the row says "Approved by Liam · 10:00" and goes after its hold.
- Given an item answered with the option `request-changes` that its source doesn't mark `sentBack`,
  when the Inbox reads it,
  then its row goes as any answered row does.
- Given a sent-back item whose asker has no name,
  then its row's line is "Waiting on the agent".
