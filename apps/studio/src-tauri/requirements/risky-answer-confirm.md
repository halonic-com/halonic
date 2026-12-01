# studio.src-tauri.risky-answer-confirm

- Status: draft
- Since: unreleased
- Source: architecture note HAL-17491, section 6.8 condition 2 (revision 17), decided on HAL-20274; plan on HAL-20278, approved by Liam, with Julian's additions; task HAL-20441; the note, format characters and the command-level test from the review on HAL-20469; the approval desk from HAL-21572, plan approved by Liam on HAL-22361

When the page calls `agent_host_request` with `POST /v1/messaging/answer` and the agent host holds the answer while its approval desk waits on a `risky-answer` approval (`agent-host.approval-desk-gate`), the shell shall read that approval with `POST /v1/approvals/list` and show its own native dialog with the approval's question only, as the host built it: who asks and the item's title, what the approve reaches, the note and the answer picked. The shell shall show each approval once. It shall answer the approval with `POST /v1/approvals/answer`, `yes` only when the person approves and `no` otherwise, signed with its confirmer key (`studio.src-tauri.crates.approval-confirmer.approval-confirmer`) for that approval's id and digest; without a key it shall send an unsigned `no`, which the host declines at once. When the person doesn't approve and the host sends nothing, the page shall get the refusal `declined`. When the person approves but the host sends nothing because the shell couldn't confirm the yes, the page shall get the refusal `unconfirmed` with the reason `no-key` when the shell has no key, or `other-key` when the host declined its signed `yes` because it keeps another key, and shell.log shall name the lost-key fix for `other-key` (HAL-22589). Otherwise the page shall get the host's answer as the host gave it. The page's route table shall hold neither `POST /v1/approvals/list` nor `POST /v1/approvals/answer`, so the shell refuses a page's call to either as `unknown_route` before anything reaches the host.

## Examples

- Given the host holds Ada's request to hire Iris with `ACME_DEPLOY_TOKEN` bound to a secret on its desk,
  when the person cancels the dialog,
  then the shell sends a signed `no`, the host sends nothing and the page gets `declined`.
- Given the same approval,
  when the person approves,
  then the shell sends a signed `yes` for the approval's id and digest and the page gets the host's answer.
- Given a shell with no keychain,
  when the person approves,
  then the shell sends an unsigned `no` and the page gets `unconfirmed` with the reason `no-key`.
- Given a host that keeps another computer's confirmer key,
  when the person approves,
  then the shell sends a signed `yes`, the host declines it and the page gets `unconfirmed` with the reason `other-key`.
- Given the page calls `POST /v1/approvals/answer` or `POST /v1/approvals/list`,
  then the shell refuses it as `unknown_route` and starts no host.
