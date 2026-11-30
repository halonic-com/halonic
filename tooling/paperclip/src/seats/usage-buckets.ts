/**
 * Turns Paperclip's cost rows into 10-minute `AgentUsage` buckets, each on
 * the seat the agent was on when the row was made. No I/O here: the read job
 * loads the rows and placements and stores what this returns.
 */

import type { AgentId, AgentUsage, Placement, SeatId } from "./records.ts";

/** One `cost_events` row, in the plugin's words. */
export interface CostRow {
  readonly agentId: AgentId;
  readonly runId: string;
  readonly model: string;
  /** When the cost was recorded (the end of the run), as an ISO time. */
  readonly occurredAt: string;
  readonly inputTokens: number;
  readonly cachedInputTokens: number;
  readonly outputTokens: number;
  /** The user responsible for the row's run; `undefined` when it had none. */
  readonly responsibleUserId?: string | undefined;
}

/**
 * A row's own seat apart from its agent's placement: for an agent on its
 * user's default, the seat of that run's responsible user, or no seat when
 * that user has none. `undefined` means the row goes by the placement.
 */
export type RowSeat = (row: CostRow) => { readonly seatId: SeatId | undefined } | undefined;

export const bucketMs = 10 * 60_000;

/** The start of the 10-minute bucket that holds `at`, as an ISO time. */
export function bucketStart(at: string): string {
  const ms = Date.parse(at);
  return new Date(ms - (ms % bucketMs)).toISOString();
}

/** The seat `agentId` was on at `at`: the placement whose `[from, to)` holds it. */
export function seatAt(
  placements: readonly Placement[],
  agentId: AgentId,
  at: string,
): SeatId | undefined {
  const atMs = Date.parse(at);
  const holding = placements.find(
    (placement) =>
      placement.agentId === agentId &&
      Date.parse(placement.from) <= atMs &&
      (placement.to === undefined || atMs < Date.parse(placement.to)),
  );
  return holding?.seatId;
}

/**
 * How many distinct runs in `rows` have no seat: no placement holds any of
 * their rows. A run with one row on a seat counts as seated, so a run that
 * spans a placement change is never counted as unknown.
 */
export function unknownSeatRunCount(
  rows: readonly CostRow[],
  placements: readonly Placement[],
): number {
  const seated = new Set<string>();
  const unseated = new Set<string>();
  for (const row of rows) {
    const runs = seatAt(placements, row.agentId, row.occurredAt) === undefined ? unseated : seated;
    runs.add(row.runId);
  }
  return [...unseated].filter((runId) => !seated.has(runId)).length;
}

interface Bucket {
  usage: AgentUsage;
  readonly runIds: Set<string>;
}

/**
 * Sums `rows` per (agent, seat, model, bucket). `runs` counts the distinct
 * runs in a bucket. A row goes to its `rowSeat` when that decides it, even
 * when it decides no seat, otherwise to the seat its agent was placed on. The result is sorted by bucket, then
 * agent, seat and model, so the same rows always give the same list.
 */
export function usageBuckets(
  rows: readonly CostRow[],
  placements: readonly Placement[],
  rowSeat: RowSeat = () => undefined,
): AgentUsage[] {
  const buckets = new Map<string, Bucket>();
  for (const row of rows) {
    const own = rowSeat(row);
    const seatId = own === undefined ? seatAt(placements, row.agentId, row.occurredAt) : own.seatId;
    const start = bucketStart(row.occurredAt);
    const key = JSON.stringify([start, row.agentId, seatId ?? "", row.model]);
    const bucket = buckets.get(key) ?? {
      usage: {
        agentId: row.agentId,
        seatId,
        model: row.model,
        bucketStart: start,
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        runs: 0,
      },
      runIds: new Set<string>(),
    };
    bucket.runIds.add(row.runId);
    bucket.usage = {
      ...bucket.usage,
      inputTokens: bucket.usage.inputTokens + row.inputTokens,
      cachedInputTokens: bucket.usage.cachedInputTokens + row.cachedInputTokens,
      outputTokens: bucket.usage.outputTokens + row.outputTokens,
      runs: bucket.runIds.size,
    };
    buckets.set(key, bucket);
  }
  // The keys start with the bucket's ISO time, which sorts as text.
  const keys = [...buckets.keys()].sort();
  return keys.flatMap((key) => {
    const bucket = buckets.get(key);
    return bucket === undefined ? [] : [bucket.usage];
  });
}
