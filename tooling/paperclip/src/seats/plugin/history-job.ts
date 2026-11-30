import {
  type AgentSeatMatch,
  agentSeatMatch,
  onUserDefault,
  userDefaultSeat,
} from "../agent-seat.ts";
import { placementChanges } from "../placements.ts";
import type { AgentActivity, AgentId, SeatId } from "../records.ts";
import { bucketMs, bucketStart, type RowSeat, usageBuckets } from "../usage-buckets.ts";
import type { HistoryStore } from "./history-store.ts";
import type { PaperclipTables } from "./paperclip-tables.ts";
import { type ReadJobApi, seatsOwner } from "./read-job.ts";

/**
 * How far back each run sums the cost rows again. A cost row is written when
 * its run ends, so a bucket may still grow after the run that first stored
 * it; summing the last hour again each time catches those late rows.
 */
export const usageLookbackMs = 6 * bucketMs;

export interface HistoryJobDeps {
  readonly tables: PaperclipTables;
  readonly store: HistoryStore;
  readonly now: () => Date;
}

/**
 * The `seats.history` job, every 10 minutes, for the company whose settings
 * list the seats: records which seat each agent is on, its tokens per
 * 10-minute bucket and what it has on now. An agent on its responsible
 * user's default is placed by its newest run's user, and each of its cost
 * rows counts toward the seat of its own run's user only, or no seat. It logs counts only,
 * never a folder, a connection id or a user id.
 */
export async function runSeatsHistory(ctx: ReadJobApi, deps: HistoryJobDeps): Promise<void> {
  const owner = await seatsOwner(ctx);
  if (owner === undefined) {
    return;
  }
  const now = deps.now();
  const at = now.toISOString();
  const { seats, userSeats } = owner.settings;
  const agents = await deps.tables.agentsNow(owner.companyId);
  const matches = agents.map((agent) => agentSeatMatch(agent, seats, userSeats));
  const seatsNow = new Map<AgentId, SeatId | undefined>(
    agents.map((agent, index) => [agent.agentId, matches[index]?.seatId]),
  );
  const onDefault = new Set(agents.filter(onUserDefault).map((agent) => agent.agentId));
  // A row of an agent on its user's default counts only on its own run's
  // user's seat: a row whose user has no seat, or that has no user, is on
  // no seat rather than on another user's.
  const rowSeat: RowSeat = (row) =>
    onDefault.has(row.agentId)
      ? {
          seatId:
            row.responsibleUserId === undefined
              ? undefined
              : userDefaultSeat(row.responsibleUserId, seats, userSeats),
        }
      : undefined;

  const since = bucketStart(new Date(now.getTime() - usageLookbackMs).toISOString());
  const placements = await deps.store.placementsSince(since);
  const changes = placementChanges(placements, seatsNow, at, "observed");
  await deps.store.savePlacementChanges(changes);

  // The placements as they stand now: closed ones end now, new ones start now.
  const current = [
    ...placements.filter((placement) => !changes.closed.some((closed) => same(closed, placement))),
    ...changes.closed,
    ...changes.opened,
  ];
  const usage = usageBuckets(
    await deps.tables.costRowsSince(owner.companyId, since),
    current,
    rowSeat,
  );
  await deps.store.saveUsage(usage);

  const activity: AgentActivity[] = agents
    .filter((agent) => seatsNow.get(agent.agentId) !== undefined)
    .map((agent) => ({
      agentId: agent.agentId,
      at: bucketStart(at),
      runningRuns: agent.runningRuns,
      queuedRuns: agent.queuedRuns,
      openTasks: agent.openTasks,
      cap: agent.cap,
      model: agent.model,
    }));
  await deps.store.recordActivity(activity);

  ctx.logger.info(
    `seats.history: ${activity.length} agents on a seat, ${changes.opened.length} placements started, ${changes.closed.length} ended, ${usage.length} usage buckets.${noSeatText(matches)}`,
    { companyId: owner.companyId },
  );
}

/** The agents on no seat, counted by why: " On no seat: 2 other-connection, 1 no-sign-in." */
function noSeatText(matches: readonly AgentSeatMatch[]): string {
  const counts = new Map<string, number>();
  for (const match of matches) {
    if (match.seatId === undefined) {
      counts.set(match.reason, (counts.get(match.reason) ?? 0) + 1);
    }
  }
  if (counts.size === 0) {
    return "";
  }
  const parts = [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  return ` On no seat: ${parts.map(([reason, count]) => `${count} ${reason}`).join(", ")}.`;
}

function same(
  a: { readonly agentId: string; readonly from: string },
  b: { readonly agentId: string; readonly from: string },
): boolean {
  return a.agentId === b.agentId && a.from === b.from;
}
