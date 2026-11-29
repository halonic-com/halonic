# Decision: the click test checks again that a sent-back approval stays in the Inbox's list

- Task: HAL-21336
- Approval: the board's acceptance item 7 on HAL-19002 (an approval sent back for changes stays in the Inbox); plan approved by Liam on HAL-21506; the row's words decided by the team on HAL-21336
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:MaF2uKcAcf/JbV22Z/aJkQg0lhhZkKYg5zpbfcPTp3GNNQJ5lOPKDJkLj1XW/vpvMD1C3PhtW89JWb6aqyAWCQ==

## What changes

The Inbox keeps the row of an approval sent back with Request changes (`inbox.sent-back-row`, new). The click test's strategy approval step gets back the check it lost in #6941: back on the Inbox's list, a row still says "Waiting on" for the sent-back copy, or the step fails as `LEFT_INBOX`. `studio-click-test.approval-card-steps` says so in place of the sentence that left the check to HAL-21336, and its unit test for the passing step now shows that row. No test was weakened or skipped: the step checks more than before.

## Why

The check was taken out only because the Inbox dropped the row. The Inbox keeps it now, so the click test holds it to that.

## Covers

- studio-click-test.approval-card-steps
- packages/testing/studio-click-test/src/approval-card-steps.test.ts
