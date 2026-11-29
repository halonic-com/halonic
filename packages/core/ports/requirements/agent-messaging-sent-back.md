# ports.agent-messaging-sent-back

- Status: active
- Since: unreleased
- Source: HAL-21336 (the board's acceptance item 7 on HAL-19002: an approval sent back for changes stays in the Inbox); plan approved by Liam on HAL-21506

The `AgentMessaging` port shall let a provider mark an answered inbox item whose answer sent it back to whoever asked, instead of settling it, with `sentBack` on its `answered` state, so apps can keep listing it, answered, with no answer controls. `sentBack` shall be set only on the `answered` state, and only `true` shall count. When an answer sends its item back, the answer's `answered` result shall carry `sentBack` too, so a copy kept from the result lists the item as sent back before the next read. When the asker puts the item again, it shall come back as `open` under the same id, with no `sentBack`; when it ends, it shall have its final state, with no `sentBack`.

## Examples

- Given a Paperclip approval sent back with Request changes,
  when the inbox items are listed,
  then its state is `answered` with the option `request-changes` and `sentBack`.
- Given an open Paperclip approval,
  when the person answers it with Request changes,
  then the result is `answered` with `sentBack`.
- Given an item answered with Approve,
  when the inbox items are listed,
  then its state has no `sentBack`.
- Given a sent-back item its asker put again,
  when the inbox items are listed,
  then the same id lists as `open`.
