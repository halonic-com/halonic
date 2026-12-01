# ports.agent-messaging-open-asks

- Status: active
- Since: unreleased
- Source: Liam's review on #6056 (HAL-18223) and his decision on HAL-22476 (option A, a port call)

The `AgentMessaging` port shall list, in one call (`listOpenAsks`), the open asks of a source's
conversations: each work line under a conversation's message that asks the person, whose work has
an open inbox item of the conversation's source, as the conversation, the asking agent and that item.
It lists them oldest item first. A work line whose item is answered or closed, or whose item comes
from another source, is no open ask. A source whose work lines never ask the person shall list none,
and shall read nothing to find that out.

## Examples

- Given a channel whose message has an `asks-you` work line for the agent Ada, and an open inbox
  item of the channel's source on that work,
  when the open asks are listed,
  then they hold one ask: that channel, Ada and that item.
- Given the same channel once the item is answered,
  when the open asks are listed,
  then they hold none.
- Given a Paperclip source,
  when the open asks are listed,
  then they hold none, and no request reaches Paperclip.
