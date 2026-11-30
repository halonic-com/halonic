import type { ApprovalDesk, OpenApproval } from "@halonicjs/app";
import type { BridgeApprovalDecision, BridgeApprovals } from "@halonicjs/ports";

/** How long an approval waits for any client's answer before the host takes it as "no". */
export const defaultApprovalWaitMs = 15 * 60_000;

/** What the gate needs besides the desk: whose run asks, and Studio's dialog as one client. */
export interface ApprovalGateOptions {
  runId: string;
  agentId: string;
  /** Studio's own dialog. It is one client of the desk; the host never waits on it alone. */
  studio: BridgeApprovals;
  /** Told when Studio's dialog fails or isn't there; the approval still waits for other clients. */
  studioFailed: (error: unknown) => void;
  waitMs?: number;
  now?: () => Date;
}

/**
 * The bridge's approvals, decided by the host: each request goes on the
 * host's {@link ApprovalDesk}, which publishes it to every client, Studio's
 * dialog among them, and the first answer decides. Nobody answering within
 * the wait is "no", and so is a Studio that fails or isn't running: the
 * action never runs without a yes (requirement `agent-host.approval-desk`).
 */
export function gatedApprovals(desk: ApprovalDesk, options: ApprovalGateOptions): BridgeApprovals {
  const waitMs = options.waitMs ?? defaultApprovalWaitMs;
  const now = options.now ?? (() => new Date());
  return {
    request: async (request, { signal }) => {
      signal.throwIfAborted();
      const approval: OpenApproval = {
        id: `${options.runId}:${request.callId}`,
        runId: options.runId,
        agentId: options.agentId,
        tool: request.tool,
        ...(request.connector === undefined ? {} : { connector: request.connector }),
        args: request.args,
        expiresAt: new Date(now().getTime() + waitMs).toISOString(),
      };
      const outcome = desk.request(approval);
      const timer = setTimeout(() => desk.expire(approval.id), waitMs);
      const withdraw = (): void => {
        desk.withdraw(approval.id);
      };
      signal.addEventListener("abort", withdraw, { once: true });
      const studioCall = new AbortController();
      let studioComment: string | undefined;
      options.studio.request(request, { signal: studioCall.signal }).then(
        (decision) => {
          studioComment = decision.comment;
          desk.answer(approval.id, decision.approved, "studio");
        },
        (error: unknown) => {
          if (!studioCall.signal.aborted) options.studioFailed(error);
        },
      );
      try {
        const ended = await outcome;
        if (ended === "withdrawn") throw signal.reason;
        const decision: BridgeApprovalDecision = { approved: ended === "approved" };
        if (ended === "approved" && studioComment !== undefined) decision.comment = studioComment;
        return decision;
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", withdraw);
        // Another client answered first, or time ran out: Studio's dialog closes.
        studioCall.abort();
      }
    },
  };
}
