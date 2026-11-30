import type { ApprovalDesk } from "@halonicjs/app";
import { s } from "@halonicjs/schema-kit";
import { type HostRoute, sendError, sendJson } from "../server/host-server.ts";
import { readCheckedBody } from "../server/json-body.ts";

const listBody = s.object({}).strict();
// The desk checks every field's strict format and the signature itself; this only bounds the size.
const answerBody = s
  .object({
    id: s.string().max(64),
    digest: s.string().max(64),
    answer: s.string().max(3),
    host: s.string().max(256),
    signature: s.string().max(512),
  })
  .strict();

/** What the approval routes reach. */
export interface ApprovalRouteDeps {
  desk: Pick<ApprovalDesk, "list" | "answer">;
  /** Where the host writes what failed; never a key. */
  log: (text: string) => void;
}

/**
 * The approval desk over loopback, behind the launch token like every host route
 * (`agent-host.approval-desk-gate`), so the desktop is one client of it among others:
 *
 * - `POST /v1/approvals/list` with `{}` answers `{ approvals }`, the ones that still wait;
 * - `POST /v1/approvals/answer` with `{ id, digest, answer, host, signature }` answers
 *   `{ status }`: the outcome it ended the approval with, or `unknown` for an id none waits on.
 *
 * Only an answer signed with the confirmer's key can say yes. There is no route to register that
 * key: only the shell's start-up channel can, so a client holding the launch token can't.
 */
export function approvalRoutes(deps: ApprovalRouteDeps): HostRoute[] {
  return [
    {
      method: "POST",
      path: "/v1/approvals/list",
      handle: async (request, response) => {
        if ((await readCheckedBody(request, response, listBody)) === undefined) return;
        try {
          sendJson(response, 200, { approvals: await deps.desk.list() });
        } catch (error) {
          failed(deps, response, "/v1/approvals/list", error);
        }
      },
    },
    {
      method: "POST",
      path: "/v1/approvals/answer",
      handle: async (request, response) => {
        const body = await readCheckedBody(request, response, answerBody);
        if (body === undefined) return;
        try {
          sendJson(response, 200, { status: await deps.desk.answer(body) });
        } catch (error) {
          failed(deps, response, "/v1/approvals/answer", error);
        }
      },
    },
  ];
}

function failed(
  deps: ApprovalRouteDeps,
  response: Parameters<HostRoute["handle"]>[1],
  path: string,
  error: unknown,
): void {
  deps.log(
    `Approvals failed at ${path}: ${error instanceof Error ? `${error.name}: ${error.message}` : "an unknown error"}\n`,
  );
  sendError(response, 500, "approvals_failed", "The approvals couldn't be read or answered.");
}
