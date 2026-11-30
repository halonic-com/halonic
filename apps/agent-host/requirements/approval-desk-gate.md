# agent-host.approval-desk-gate

- Status: draft
- Since: unreleased
- Source: HAL-22217 (step 5d part 2 of the plan on HAL-21548); `app.approval-desk`; `fs-node.approval-desk-files`

Where the agent host has a profile folder, it shall keep its open approvals and the one confirmer key it trusts in the profile's `approvals` folder, and shall decline every approval left open by an earlier start before it serves a request. The host shall serve `POST /v1/approvals/list`, which answers the approvals that still wait, and `POST /v1/approvals/answer`, which takes a signed answer and answers how the approval ended, both behind the launch token. When an action waits on an approval, the host shall run it only when the desk ends that approval as approved: a signed no, an answer not signed with the confirmer's key, an answer for another approval, a replayed answer, a restart and no answer before the deadline shall each leave the action unrun. When the answer routes have the desk and an answer approves or accepts a risky inbox item, the host shall publish `approval.requested` and send the answer only when the desk ends that approval as approved and the item, read again, still gives the approval's digest, and shall not serve `POST /v1/messaging/answer-confirmed`. The host shall serve no route that registers a confirmer key: only the shell's start-up channel may register one, and the first key registered stays. When the host stops, or the desk fails to start, the host shall stop the desk's deadline scheduler, so it can exit when its input closes.

## Examples

- Given an agent's risky action waiting on the desk and no desktop running,
  when a client posts the confirmer's signed yes for that approval,
  then the action runs, and before that it doesn't.
- Given an approval with a deadline that passes,
  when nobody answers,
  then the action doesn't run and nothing waits any more.
- Given a yes that approved one action,
  when it is posted again while a second action waits,
  then the answer is `unknown` and the second action doesn't run.
- Given a request with a wrong launch token,
  when it asks for the open approvals,
  then the answer is 401.
- Given a risky approve sent to `POST /v1/messaging/answer` with the desk wired,
  when a client posts the confirmer's signed no, or the item changes before a yes,
  then the answer is 409 `not_approved` and nothing reaches the source.
