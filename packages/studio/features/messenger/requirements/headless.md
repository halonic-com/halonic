# messenger.headless

- Status: active
- Since: unreleased
- Source: HAL-21563 (renderer prep step 3b of the plan on HAL-21548, with the board's addition of 29 Nov, 09:52 CET: ranged reads, not whole lists)

The Messenger shall run without screens: its feature shall register and offer its services with no React or React DOM loaded, so another renderer, or a test in Node, can send a message, set a read mark and pin a chat through them. The Messenger shall read its list of chats, and a chat's messages, by range (as `app.ranged-lists` reads a list), newest first, so a renderer never needs the whole list. A row's id in a ranged read shall name its chat's source and id, since two sources can reuse a chat's id. When its chats change, the Messenger shall tell a watcher how the list changed, by id, instead of sending the whole list again; a change that leaves the list as it was shall tell nothing.

## Examples

- Given Chief's chat on an online source, when a headless app sends "On it" to it, then the source holds the message and the chat's newest message is "On it".
- Given Chief's chat with one unread message from Chief, when a headless app marks the chat read, then the chat counts no unread message.
- Given Chief's chat, when a headless app pins it, then the pins list Chief's chat first.
- Given three chats, when a headless app reads 1 row from position 1, then the page holds the second-newest chat, starts at 1 and has total 3.
- Given a watcher of the list, when an agent writes in a chat that isn't the newest, then the watcher hears that chat removed and added again at the top, and nothing else.
- Given the headless app's run in a fresh Node, when its modules are listed, then neither React nor React DOM is among them.
