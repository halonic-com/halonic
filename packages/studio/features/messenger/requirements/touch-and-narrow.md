# messenger.touch-and-narrow

- Status: active
- Since: unreleased
- Source: Noah's look check of 0.2.1 on HAL-22563, findings 3 to 6, routed on HAL-22593

The Messenger shall fit a touch screen and a narrow window as well as a wide one. With a coarse pointer, **Search chats** and **Find in this chat** shall take the kit's icon button touch size, as the buttons beside them do, and the chat rows shall show their time and no **Mark as read** or **Mark as unread**, which the chat's ··· menu keeps. While one pane shows at a time, **Back to chats** shall lead with a back chevron whose left edge lines up with the chat header's picture. The line under the chat header's name shall never shorten the agent's state (Idle, Working): the connection's names before it shall take the ellipsis, and while the line has no room for a letter of them and the ellipsis, the line shall show the state alone.

## Examples

- Given the Messenger on a touch screen,
  when it shows the list and a chat,
  then **Search chats** and **Find in this chat** measure at least 44 × 44 px.
- Given the Messenger on a touch screen and a read chat whose agent wrote last,
  when the person comes back from that chat with **Back to chats**,
  then its row shows its time, no row shows **Mark as unread**, and the chat's ··· menu still has it.
- Given a window under 900 px wide with Chief's chat open,
  when it shows,
  then **Back to chats** holds a back chevron, drawn from the same left edge as Chief's picture under it.
- Given Chief's chat from "Paperclip · Acme", Idle, in a window 390 px or 320 px wide,
  when the header shows,
  then the line reads "Paperclip · Ac… · Idle", with "Idle" whole.
