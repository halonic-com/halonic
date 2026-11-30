# agent-host.approval-desk

- Status: active
- Since: unreleased
- Source: HAL-21570, row 5d of plan HAL-21548 (approved; board item 5, 29 Nov 2026: enforce the rules where agents run, clients only ask and show; the board's addition on HAL-10: approvals survive a reconnect)

When a bridge's program asks for an approval, the agent host shall put it on the host's approval desk (`app.approval-desk`), which publishes `approval.requested`, and shall let the action run only when a client's answer says yes. Studio's dialog shall be one client of the desk: its answer decides like any other, and the host shall close it once the approval ends. When no client answers within the wait (15 minutes by default), or Studio isn't running and nobody else answers, the host shall answer "no". When the run is cancelled first, the host shall withdraw the approval. The host shall serve, to any client with the launch token, `GET /v1/approvals` with the open approvals, `GET /v1/approvals/events` as an NDJSON stream that starts with the open approvals and then carries each of the desk's events, and `POST /v1/approvals/answer` with `{ id, approved, client }`, which answers `{ status: "answered" }` or `{ status: "unknown" }` when the approval no longer waits.

## Examples

- Given no desktop running, when the program asks to run `Bash`, then `approval.requested` is published and the action waits; when a client answers yes, it runs.
- Given a waiting approval, when a client answers no, or nobody answers within the wait, then the action doesn't run.
- Given a client that connects after the request, when it reads `GET /v1/approvals`, then it finds the approval, and its answer decides it.
