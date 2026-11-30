import type { ApprovalDesk } from "@halonicjs/app";
import { s } from "@halonicjs/schema-kit";
import { type HostRoute, sendJson } from "../server/host-server.ts";
import { readCheckedBody } from "../server/json-body.ts";
import { startNdjsonStream } from "../server/ndjson-stream.ts";

const answerApprovalBody = s
  .object({ id: s.string().min(1), approved: s.boolean(), client: s.string().min(1).max(64) })
  .strict();

/**
 * The host's approvals for every client that holds the launch token, Studio's
 * dialog, a web page or a phone relay alike (`agent-host.approval-desk`):
 *
 * - `GET /v1/approvals` answers `{ approvals }`, the ones still waiting, so a
 *   client that starts or reconnects late shows them.
 * - `GET /v1/approvals/events` answers an NDJSON stream: first
 *   `{ type: "open", approvals }`, then each of the desk's events as
 *   `{ type: "event", envelope }`, for as long as the client stays.
 * - `POST /v1/approvals/answer` with `{ id, approved, client }` answers one;
 *   `{ status: "unknown" }` when it no longer waits (answered, timed out or withdrawn).
 */
export function approvalRoutes(desk: ApprovalDesk): HostRoute[] {
  return [
    {
      method: "GET",
      path: "/v1/approvals",
      handle: (_request, response) => sendJson(response, 200, { approvals: desk.open() }),
    },
    {
      method: "GET",
      path: "/v1/approvals/events",
      handle: async (_request, response) => {
        const stream = startNdjsonStream(response);
        // Subscribed before the list is read, so no event between the two is lost.
        const unsubscribe = desk.events.subscribe((envelope) =>
          stream.send({ type: "event", envelope }),
        );
        stream.send({ type: "open", approvals: desk.open() });
        try {
          await stream.ended;
        } finally {
          unsubscribe();
        }
      },
    },
    {
      method: "POST",
      path: "/v1/approvals/answer",
      handle: async (request, response) => {
        const body = await readCheckedBody(request, response, answerApprovalBody);
        if (body === undefined) return;
        sendJson(response, 200, { status: desk.answer(body.id, body.approved, body.client) });
      },
    },
  ];
}
