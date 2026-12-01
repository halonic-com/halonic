# messenger.touch-and-narrow

- Status: active
- Since: unreleased
- Source: Noah's look check of 0.2.1 on HAL-22563, findings 3 to 6, routed on HAL-22593; Noah's design check of #7477 on HAL-22614

The Messenger shall fit a touch screen and a narrow window as well as a wide one. With a coarse pointer, **Search chats** and **Find in this chat** shall take the kit's icon button touch size, as the buttons beside them do, and the chat rows shall show their time and no **Mark as read** or **Mark as unread**: opening a chat marks it read, and its ··· menu keeps **Mark as unread**. While one pane shows at a time, **Back to chats** shall lead with a back chevron whose left edge lines up with the chat header's picture. The line under the chat header's name shall never shorten the agent's state (Idle, Working): the connection's names before it shall take the ellipsis, and while the line is under 90 px wide, it shall show the state alone. On a phone, the chat header's buttons shall sit edge to edge, so the line under the name keeps the room the 48 px buttons take.

## Examples

- Given the Messenger on a touch screen,
  when it shows the list and a chat,
  then the touch targets of **Search chats** and **Find in this chat** measure at least 48 × 48 px.
- Given the Messenger on a touch screen and a read chat whose agent wrote last,
  when the person comes back from that chat with **Back to chats**,
  then its row shows its time, no row shows **Mark as unread**, and the chat's ··· menu still has it.
- Given a window under 900 px wide with Chief's chat open,
  when it shows,
  then **Back to chats** holds a back chevron, drawn from the same left edge as Chief's picture under it.
- Given Chief's chat from "Paperclip · Acme", Idle, in a window 390 px wide,
  when the header shows,
  then the line reads "Paperclip · Ac… · Idle", with "Idle" whole.
- Given the same chat in a window 320 px wide,
  when the header shows,
  then the line reads "Idle", with no names and no dot.
- Given a window 820 × 700 with Leo's chat open and three chats pinned,
  when Leo's chat is pinned and "You can pin up to 3 chats." shows as a toast,
  then the toast sits 8px above the message box and covers no part of Send (`kit.toast-clear-of-box`).
