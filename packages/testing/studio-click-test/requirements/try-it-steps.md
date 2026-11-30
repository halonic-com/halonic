# studio-click-test.try-it-steps

- Status: active
- Since: unreleased
- Source: HAL-18716 point 6 (the board's yes, 25 Nov), HAL-18869

When the Settings steps have opened the demo again, the click test shall check Writer's Try it chat:

1. **The chat comes back (the chat-comes-back step):** opening Writer from the Agents list shows the message the engine step sent, read from the saved chats (`agents.chat.saved`).
2. **A key is held (the key-held step):** a message holding a made-up key, sent with Enter, stays out of the chat while the key line ("This looks like an API key. …") shows under the box; **Send anyway** then sends it, and the line goes (`agents.chat.box-lines`).

Both need the engine step to have passed. The Build chat has no step: the desktop app doesn't load the Assistant feature.

## Examples

- Given Writer's page stays on screen after Agents is clicked,
  then the chat-comes-back step fails as `STILL_ON_WRITER`.
- Given Writer opens again on an empty chat,
  then the chat-comes-back step fails as `NOT_SAVED`.
- Given the message with the key shows in the chat at once,
  then the key-held step fails as `KEY_SENT`.
- Given the key line stays after **Send anyway**, or the message never shows,
  then the key-held step fails as `NOT_SENT`.
