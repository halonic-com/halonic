# assistant.home.chat-text

- Status: draft
- Since: unreleased
- Source: HAL-22574 (plan approved on the task); HAL-20673 rail flows, line 18

When a feature starts a new Build chat for Home with a text (`AiChats.newChat`), the Assistant shall put the text in the chat's box, unsent, as the New workflow dialog's Describe link does in the side panel, and the chat shall have no message until the person sends it.

## Examples

- Given Home's Get set up starts a chat with "Add an agent to this folder",
  when the chat opens,
  then its box holds "Add an agent to this folder", and nothing is sent.
