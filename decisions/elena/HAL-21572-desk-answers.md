# Decision: risky inbox answers wait on the agent host's approval desk, answered by the shell's signed yes or no

- Task: HAL-21572
- Approval: plan approved by Liam on HAL-22361 (the confirmer key, and a documented fix for a lost key instead of a dialog); Julian's security notes on #7353 asked for this note; Liam reviews the pull request and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:y32NrXQN+L29V4vljRCjlJQn8/Sms3RTeolGNz5q8cHlAOuu3dGhIrTUaRZMQaTAu9Y/Ow7PzFwT79K4w4OACg==

## What changes

Studio's agent hosts with a profile folder, the full host and the Windows messaging-only host, now have their risky inbox answers wait on their approval desk (`agent-host.approval-desk-gate`) instead of answering 409 `needs_confirmation`. The shell no longer sends `POST /v1/messaging/answer-confirmed`: while the page's answer waits, it reads `POST /v1/approvals/list`, asks the host's question in its own native dialog, and sends `POST /v1/approvals/answer` signed with its confirmer key. The desk now waits 90 seconds instead of 5 minutes, so it ends before the shell's 120-second limit on a host call.

- `agent-host.risky-answer-confirm` (active): the 409 `needs_confirmation` answer and the `answer-confirmed` route now hold only where the host has no approval desk, which is a host without a profile folder. The first example says so. Everything else, the fresh read, the digest and the refusals, is unchanged, and its tests still run against the routes without a desk.
- `studio.src-tauri.risky-answer-confirm` (draft): rewritten for the desk. The shell's own building of the question from the host's confirmation goes, with its example for the budget override's note: the host builds that question through the same rule in `halonic-app-rules` (`risky_answer`), and the desk shows the whole of it, as Julian asked on #7353. The shell tests that asserted the confirmed send now assert the signed answers.
- `agent-host.messaging-only` (draft): with a profile folder, that host also serves the two approval routes, and its risky answers wait on its own desk.

No test is skipped. The shell tests for `answer-confirmed` are replaced by tests of the signed yes, the signed no, the unsigned no without a key, and the page's refused calls to the approval routes.

## Why

A page could approve a hire or a secret only through the shell's dialog before, but the decision of what is risky and what the person is asked sat in the Tauri shell. With the desk, the host decides and holds the answer, any client can see the approval, and only a yes signed with the key no page holds lets it go (plan row 5f on HAL-21548).

## Covers

- agent-host.risky-answer-confirm
- studio.src-tauri.risky-answer-confirm
- agent-host.messaging-only
