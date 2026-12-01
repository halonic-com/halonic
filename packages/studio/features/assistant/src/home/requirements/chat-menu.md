# assistant.home.chat-menu

- Status: active
- Since: unreleased
- Source: HAL-22573; HAL-22565; HAL-20673 rail flows, section 2, lines 20 and 22

When Home draws a chat through `AiChats.render` with its own menu entries, the chat's ⋮ shall list those entries first, in Home's order and words, then a divider, then Rename, a divider and Delete chat…, and picking an entry shall call Home back. Without entries, ⋮ shall be as before: Rename, a divider and Delete chat…. When Home draws the chat again with other entries, the open pane shall show them without being drawn anew.

## Examples

- Given Home draws "Triage" with the entry "Pin chat",
  when the person opens ⋮,
  then it lists Pin chat, Rename, Delete chat…, with a divider after Pin chat and after Rename.
- Given that menu,
  when the person picks Pin chat,
  then Home is called back.
- Given Home draws "Triage" without entries,
  when the person opens ⋮,
  then it lists Rename and Delete chat….
- Given ⋮ shows "Pin chat",
  when Home draws the chat again with "Unpin chat" instead,
  then ⋮ shows Unpin chat, in the same pane.
