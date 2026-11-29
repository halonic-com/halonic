# Decision: an approval sent back with Request changes is marked `sentBack`

- Task: HAL-21336
- Approval: plan approved by Liam on HAL-21506, for the board's acceptance item 7 on HAL-19002 (an approval sent back for changes stays in the Inbox)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:5TJ0Sy9pMfQfxX4gT+jGfj3I6MVCjhH/P+wEwVcct25UTTIA3klh8OZwP+NZOXv5GHGo2aAT0hWk6oGYzU/QDw==

## What changes

The `AgentMessaging` port's `answered` state gains an optional `sentBack`, version 7. The Paperclip provider sets it on an approval that is `revision_requested`, on every list, until the approval is pending again or ends. `paperclip-client.approval-fields` gains that clause and one example, and its test for a `revision_requested` approval now also expects `sentBack`. The `answered` result of `answer` carries `sentBack` too when the answer sent the item back, so the server's stored copy keeps the mark before its next sync; the test for sending Request changes now expects it on the result. Nothing was retired, and no test was weakened or skipped.

## Why

The Inbox could not tell an approval sent back for changes from one that was approved: both arrived as answered, so the row left the list although the approval still waits on the agent. With the mark, the Inbox can keep the row without reading a Paperclip option's id.

## Covers

- paperclip-client.approval-fields
- packages/adapters/paperclip-client/src/approval-fields.test.ts
