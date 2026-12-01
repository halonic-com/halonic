# home.pinned-chats

- Status: active
- Since: unreleased
- Source: HAL-20673 rail flows, document `rail-flows`, lines 20, 22 and 23 (pinned chats first, up to 3, the most recently pinned first, "You can pin up to 3 chats."); HAL-22565, which asks Home to pin as `messenger.pinned-chats` does

The ··· menu of the AI chat open in Home's content pane shall offer **Pin chat**, or **Unpin chat** while the chat is pinned, as its first entry. After each pin or unpin, Home shall read out "Chat pinned." or "Chat unpinned." in the page's status region. While at least one listed AI chat is pinned, Home's list column shall show "New chat", then the pinned chats under "Pinned", the most recently pinned first, then the other AI chats, the newest message first. Home shall keep the pins on this device, so they outlive a restart, and shall keep at most 3 pinned chats of the open folder: a pin whose chat the folder's chats don't list (deleted, or another folder's) shall not count, and each folder keeps its own 3. Home shall keep at most 30 pins on this device in all; past that, it shall drop the oldest pin whose chat isn't listed, never a listed one. Each pin or unpin shall leave the pins another Studio window kept in the meantime as they are. If the person pins a fourth chat, then Home shall keep the three, read out "You can pin up to 3 chats." on every such try, and show it under "New chat" until the next pin or unpin; while one pane shows the chat, it shall say it in a toast instead.

## Examples

- Given the AI chats "Triage" (20 Nov) and "Digest" (26 Nov),
  when the person opens Triage and picks **Pin chat** in its ··· menu,
  then the list column reads New chat, Pinned, Triage, Digest.
- Given three pinned chats,
  when the person picks **Pin chat** for a fourth,
  then the three stay pinned, the fourth isn't, and "You can pin up to 3 chats." shows under New chat.
- Given Triage pinned,
  when the person picks **Unpin chat** in its ··· menu,
  then "Pinned" goes and Triage takes its place by its newest message.
- Given three pinned chats,
  when one of them is deleted and the person pins another chat,
  then that chat is pinned and nothing says the pins are full.
- Given three pinned chats in the folder acme-support,
  when the person opens the folder acme-sales and pins three of its chats,
  then the three are pinned, and acme-support's three are still pinned when it's opened again.
