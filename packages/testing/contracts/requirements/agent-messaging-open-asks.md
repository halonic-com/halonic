# contracts.agent-messaging-open-asks

- Status: active
- Since: unreleased
- Source: Liam's decision on HAL-22476 (option A, a port call for HAL-18438)

The `AgentMessaging` contract shall pass for every `AgentMessaging`, whatever carries it, for open asks: `listOpenAsks` shall give what the fake behind it lists, the channel, the asking agent and the open inbox item for each work line that asks the person, and shall give none once that item is answered.

## Examples

- Given a channel whose message has an `asks-you` work line for Chief and an open item on that work, over the server's messaging routes,
  when the open asks are listed,
  then they hold that channel, Chief and the item.
- Given the same channel once the item is answered,
  when the open asks are listed,
  then they hold none.
