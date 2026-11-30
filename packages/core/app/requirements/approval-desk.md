# app.approval-desk

- Status: active
- Since: unreleased
- Source: HAL-21570, row 5d of plan HAL-21548 (approved; the board's addition on HAL-10, 29 Nov 2026: approvals survive a reconnect)

When an action asks for a person's OK, the approval desk shall publish an `approval.requested` event with the approval as plain data and keep it in its list of open approvals until it ends. When any client answers a waiting approval, the desk shall end it with that answer, publish `approval.answered` with the outcome and who answered, and answer `unknown` to every later answer for it. When the approval is expired or withdrawn before an answer, the desk shall end it as `timed-out` or `withdrawn`, which count as "no". The desk keeps no timers of its own.

## Examples

- Given a waiting approval, when a client answers yes, then the request resolves `approved` and the open list is empty.
- Given a client that connects after the request, when it lists the open approvals, then it finds the approval and its answer ends it.
- Given a waiting approval, when it expires, then the request resolves `timed-out`, and a later yes is `unknown`.
