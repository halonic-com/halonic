# app.approval-desk

- Status: active
- Since: unreleased
- Source: HAL-21570, row 5d of plan HAL-21548 (approved; the board's addition on HAL-10, 29 Nov 2026: approvals survive a reconnect). Format and fail-closed rules: the maintainer's OK on the 5d plan (HAL-21570, 30 Nov 2026), under decision note HAL-21552 §3.

When a host asks for a `folder-trust`, `instruction-trust` or `risky-answer` approval, the approval desk shall keep it in the `OpenApprovals` port, set its deadline on the `Scheduler` port, publish `approval.requested` with `{ id, kind, question, digest, expiresAt }` and list it among the open approvals until it ends, so a client that connects late can show and answer it. Each approval's `id` shall never be reused on its host, across restarts too. While another approval is open or being opened, the desk shall answer `busy`, also for requests made at the same moment.

When a client sends the `answer approval` command `{ id, digest, answer, host, signature }`, the desk shall check each field's format strictly before verifying: `id` and `host` letters, digits, `_` and `-` (at most 64), `digest` 64 lowercase hex, `answer` `yes` or `no`, and no other field. The signature shall be Ed25519 by a key in the `ConfirmerKeys` port over the UTF-8 text `halonic-approval/v1\n<host>\n<id>\n<digest>\n<answer>`, tried against each registered key. Only a signed `yes` lets the action run, and only when the item's digest, read again, still matches; otherwise the outcome is `item_changed`.

The desk shall end the approval as `declined` for an answer that is unsigned, signed by an unknown key, names another host, has a wrong or stale digest, is malformed or comes after the deadline; when the deadline passes; and, on start, for every approval left open before a restart. An approval ends once: an answer or deadline that comes after it ended, even while its own checks ran, is `unknown` and changes nothing. A command whose `id` names no open approval is `unknown`. When the deadline can't be set, the approval is removed again and the request fails. The desk keeps no timers of its own.

## Examples

- Given a waiting approval, when a registered confirmer signs yes, then the request resolves `approved` and the open list is empty.
- Given a client that connects after the request, when it lists the open approvals, then it finds the approval and its signed answer ends it.
- Given a waiting approval, when its deadline passes, then the request resolves `declined`, and a later yes is `unknown`.
- Given a waiting approval, when an answer comes with an extra field, a newline in a field or no signature, then it is `declined`.
