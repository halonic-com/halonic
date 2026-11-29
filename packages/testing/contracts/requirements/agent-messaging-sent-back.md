# contracts.agent-messaging-sent-back

- Status: active
- Since: unreleased
- Source: HAL-21336 (the board's acceptance item 7 on HAL-19002: an approval sent back for changes stays in the Inbox); plan approved by Liam on HAL-21506

The `AgentMessaging` contract shall pass for every `AgentMessaging`, whatever carries it, for an item its answer sent back to whoever asked: the item shall list as `answered` with `sentBack`, on every list until it changes; once it is put again it shall list as `open` under the same id, and once it ends it shall list with its final state, neither with `sentBack`.

## Examples

- Given an item Ada sent back with Request changes at 10:00, over the server's messaging routes,
  when the items are listed twice,
  then both lists give it as `answered` by Ada at 10:00 with `sentBack`.
- Given that item, put again by its asker,
  when the items are listed,
  then it lists as `open` under the same id, with no `sentBack`.
- Given that item, approved by Ada afterwards,
  when the items are listed,
  then it lists as `answered` with Approve, with no `sentBack`.
