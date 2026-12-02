import type { AgentHostToolApprovalStore } from "@halonicjs/adapter-agent-host-client";
import type { ChatTurnWaiting } from "@halonicjs/ports";
import { type HostLocationOf, hostRootOf } from "../connect/host-workspace.ts";

/**
 * Reads which listed tools of a connector wait for approval from the agent host, which keeps them
 * in the profile, as the Library's status lists them (`studio.library-host-waiting`). A window
 * that opens after a run noted a tool lists it this way, and nothing here approves it: a tool
 * nobody approves stays off. The host keeps them under its own path of the folder (HAL-22663).
 */
export function hostWaitingOf(
  approvals: Pick<AgentHostToolApprovalStore, "waiting">,
  location: string,
  hostLocationOf: HostLocationOf,
): (connectorId: string) => Promise<readonly ChatTurnWaiting[]> {
  return async (connectorId) => {
    const tools = await approvals.waiting(await hostRootOf(hostLocationOf, location), connectorId);
    return tools.map((tool) => ({ source: connectorId, name: tool.name }));
  };
}
