# messenger.pinned-chats

- Status: active
- Since: unreleased
- Source: Sofia's flows on HAL-20673 (lines 20 to 23: pinned chats first, up to 3, the most recently pinned first, "You can pin up to 3 chats.", Sofia's recommended option A); Messenger's list column takes pinned and recent chats, Chief on HAL-20730 (28 Nov, 11:46 CET)

The open chat's ··· menu shall offer **Pin chat**, or **Unpin chat** while the chat is pinned, as its first entry. After each pin or unpin, the Messenger shall read out "Chat pinned." or "Chat unpinned." in the page's status region, reading only that new line. While at least one chat is pinned and no search is open, the Messenger shall list the pinned chats first, under "Pinned", the most recently pinned first, then the other chats, newest message first; the pinned chats shall end with a 1px line in the border colour, as the "Needs you" entry does. The Messenger shall keep at most 3 pinned chats of the shown sources on this device, so they outlive a restart; a pin whose chat is gone shall not count, and a new pin shall take the place of a gone pin (a channel the person left, say). A pinned chat is gone when its source is online and lists chats but not this one; a source that is offline, or lists no chats in a read, keeps its pins. A pin whose source isn't shown (another account's, or a connection removed from Connections) shall be kept but shall neither count nor make room, so each account keeps its own 3. The Messenger shall keep at most 30 pins on this device in all; past that, it shall drop the oldest pin whose source isn't shown, never a shown one. Each pin or unpin shall leave the pins another Studio window kept in the meantime as they are. If the person pins a fourth chat, then the Messenger shall keep the three, read out "You can pin up to 3 chats." on every such try, and show it under the list's header until the next pin or unpin; while one pane shows the chat, it shall say it in a toast instead. While a search is open, the Messenger shall list what it found in its own order, with no "Pinned" group.

## Examples

- Given Chief's and Mara's chats, Mara's with the newest message,
  when the board opens Chief's chat and picks **Pin chat** in its ··· menu,
  then Chief's row shows first, under "Pinned", and Mara's row follows it.
- Given three pinned chats,
  when the board picks **Pin chat** for a fourth,
  then the three stay pinned, the fourth isn't, and "You can pin up to 3 chats." shows under the list's header.
- Given Chief's chat pinned,
  when the board picks **Unpin chat** in its ··· menu,
  then "Pinned" goes and Chief's row takes its place by its newest message.
- Given a pinned channel and two pinned chats,
  when the board leaves the channel and pins a third chat,
  then the third chat is pinned and nothing says the pins are full.
- Given Chief's chat pinned, and its source offline,
  when the board pins three other chats,
  then Chief's pin stays and the third says "You can pin up to 3 chats.".
- Given Chief's chat pinned,
  when its source is removed from Connections and the board pins three other chats,
  then the three are pinned and nothing says the pins are full.
- Given Bo's account with three pinned chats, and Ada's account shown,
  when the board pins three of Ada's chats,
  then the three are pinned, and Bo's three are still pinned when Bo's account is shown again.
