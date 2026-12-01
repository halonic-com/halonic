import type { SeatApi } from "./api.ts";
import { isExcluded, isPaidApi, type Seat } from "./checklist.ts";
import type { AgentRow, SeatMoverDeps } from "./pass.ts";
import { projectedSessionPercent, sessionPercentNow } from "./projection.ts";
import type { CapRange, SeatMoverSettings } from "./settings.ts";

/**
 * The run-cap step of the seat mover (HAL-19354, the board's scope of 30 Nov).
 * A heavy builder on a seat with room may run more at once; on a seat that is
 * filling up it runs fewer, so the seat lasts until its reset. The step sets
 * `heartbeat.maxConcurrentRuns`, only within the range the board saved for
 * the agent, raises a cap by one at a time and at most a few times an hour,
 * and lowers it to the bottom of its range at once when the seat is full.
 * Agents without a range are never touched.
 */

/** What the step keeps between passes. */
export interface RunCapMemory {
  /** Agent id → when the step raised its cap in the last hour. */
  readonly capRaisedAt?: Readonly<Record<string, readonly string[]>>;
  /** The last shadow plan commented (agents and caps), so an unchanged one isn't commented again. */
  readonly lastCapShadow?: string;
}

/** Why a cap changes. */
export type CapReason = "out-of-range" | "seat-full" | "room";

/** One planned cap change. */
export interface CapChange {
  readonly agentId: string;
  readonly name: string;
  readonly seatName: string;
  readonly from: number;
  readonly to: number;
  readonly reason: CapReason;
  /** The seat's 5-hour use the change was planned on, projected to its next reading. */
  readonly sessionPercent: number;
}

/** An agent the step may set a cap for. */
export interface CapAgent {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly connectionId: string | undefined;
  readonly cap: number | undefined;
}

const hourMs = 60 * 60_000;

/** The agent's current `heartbeat.maxConcurrentRuns`, if it has a whole number there. */
export function currentCap(runtimeConfig: Readonly<Record<string, unknown>> | null | undefined) {
  const heartbeat = runtimeConfig?.["heartbeat"] as Record<string, unknown> | undefined;
  const cap = heartbeat?.["maxConcurrentRuns"];
  return typeof cap === "number" && Number.isInteger(cap) ? cap : undefined;
}

/** The raises within the last hour, from the memory. */
function raisesInLastHour(memory: RunCapMemory, agentId: string, now: Date): string[] {
  const since = now.getTime() - hourMs;
  return (memory.capRaisedAt?.[agentId] ?? []).filter((at) => Date.parse(at) > since);
}

/** The seat's 5-hour use by its next reading, or now when there is no projection. */
function seatUse(seat: Seat, now: Date): number | undefined {
  return projectedSessionPercent(seat, now) ?? sessionPercentNow(seat, now);
}

function isFull(seat: Seat, use: number, settings: SeatMoverSettings): boolean {
  return seat.quotaHit || seat.waiting || use >= settings.sessionMovePercent;
}

/** The cap the agent should have on this seat, and why; `undefined` when it stays. */
function nextCap(
  cap: number,
  range: CapRange,
  seat: Seat,
  use: number,
  seatMayGrow: boolean,
  mayRaise: boolean,
  settings: SeatMoverSettings,
): { to: number; reason: CapReason } | undefined {
  if (cap > range.max) {
    return { to: range.max, reason: "out-of-range" };
  }
  if (cap < range.min) {
    return seatMayGrow ? { to: range.min, reason: "out-of-range" } : undefined;
  }
  if (isFull(seat, use, settings)) {
    return cap > range.min ? { to: range.min, reason: "seat-full" } : undefined;
  }
  const weekRoom = (seat.reading?.weekPercent ?? 100) < settings.weekMovePercent;
  if (use < settings.runCapRaiseBelowPercent && weekRoom && mayRaise && cap < range.max) {
    return { to: cap + 1, reason: "room" };
  }
  return undefined;
}

/**
 * The cap changes for this pass. An agent the mover moves in this pass is
 * left alone: its seat changes, and the next pass sees the new one.
 */
export function planRunCaps(
  agents: readonly CapAgent[],
  seats: ReadonlyMap<string, Seat>,
  settings: SeatMoverSettings,
  memory: RunCapMemory,
  now: Date,
  moving: ReadonlySet<string> = new Set(),
): CapChange[] {
  const changes: CapChange[] = [];
  for (const agent of agents) {
    const range = settings.runCaps[agent.key];
    const seat = agent.connectionId === undefined ? undefined : seats.get(agent.connectionId);
    const use = seat === undefined ? undefined : seatUse(seat, now);
    if (
      range === undefined ||
      agent.cap === undefined ||
      seat === undefined ||
      use === undefined ||
      moving.has(agent.id)
    ) {
      continue;
    }
    // A board-excluded or paid-API seat is no seat to grow on: its caps only come
    // down, even a cap below the board's range.
    const seatMayGrow = !isExcluded(seat, settings) && !isPaidApi(seat);
    const mayRaise =
      seatMayGrow && raisesInLastHour(memory, agent.id, now).length < settings.runCapRaisesPerHour;
    const next = nextCap(agent.cap, range, seat, use, seatMayGrow, mayRaise, settings);
    if (next !== undefined) {
      changes.push({
        agentId: agent.id,
        name: agent.name,
        seatName: seat.name,
        from: agent.cap,
        sessionPercent: Math.round(use),
        ...next,
      });
    }
  }
  return changes;
}

const reasonText: Record<CapReason, string> = {
  "out-of-range": "outside the board's range",
  "seat-full": "its seat is full or filling",
  room: "its seat has room",
};

/** One line per change, for the log and the log task. */
export function capLine(change: CapChange): string {
  return `${change.name}: run cap ${change.from} → ${change.to} (${reasonText[change.reason]}; ${change.seatName} at ${change.sessionPercent}% for 5 hours by its next reading)`;
}

/**
 * Sets the cap: reads the agent, and sends its whole `runtimeConfig` back with
 * only `heartbeat.maxConcurrentRuns` changed. Leaves an agent whose cap
 * someone else changed since the read. Answers whether it sent the change.
 */
export async function setRunCap(api: SeatApi, change: CapChange): Promise<boolean> {
  const { runtimeConfig } = await api.agent(change.agentId);
  if (currentCap(runtimeConfig) !== change.from) {
    return false;
  }
  const heartbeat = runtimeConfig["heartbeat"] as Record<string, unknown>;
  await api.setRuntimeConfig(change.agentId, {
    ...runtimeConfig,
    heartbeat: { ...heartbeat, maxConcurrentRuns: change.to },
  });
  const after = await api.agent(change.agentId);
  if (
    JSON.stringify(after.runtimeConfig["aiConnection"]) !==
    JSON.stringify(runtimeConfig["aiConnection"])
  ) {
    throw new Error(`${change.name}'s seat changed with the run cap`);
  }
  return true;
}

/** The agents with a range, as the step reads them from the agent list. */
export function capAgents(
  rows: readonly AgentRow[],
  connectionOf: (agent: AgentRow) => string | undefined,
): CapAgent[] {
  return rows
    .filter((row) => row.status !== "terminated")
    .map((row) => ({
      id: row.id,
      key: (row.urlKey ?? row.name).toLowerCase(),
      name: row.name,
      connectionId: connectionOf(row),
      cap: currentCap(row.runtimeConfig),
    }));
}

/**
 * The run-cap step of one pass. `off` does nothing; `shadow` logs the plan
 * and comments it on the log task when it changed; `act` sets the caps and
 * comments what it set.
 */
export async function runCapStep(
  deps: SeatMoverDeps,
  agents: readonly CapAgent[],
  seats: ReadonlyMap<string, Seat>,
  moving: ReadonlySet<string>,
): Promise<CapChange[]> {
  const { settings, now } = deps;
  if (settings.runCapMode === "off" || Object.keys(settings.runCaps).length === 0) {
    return [];
  }
  const memory = await deps.memory.get();
  const changes = planRunCaps(agents, seats, settings, memory, now, moving);
  for (const change of changes) {
    deps.log(`Seat mover run caps (${settings.runCapMode}): ${capLine(change)}`);
  }
  if (settings.runCapMode === "shadow") {
    await capShadowReport(deps, changes);
    return changes;
  }
  const set = await applyRunCaps(deps, changes);
  await rememberRaises(deps, set);
  if (settings.logTask !== undefined && set.length > 0) {
    await deps.comment(settings.logTask, capComment(set, "act"));
  }
  return set;
}

async function applyRunCaps(deps: SeatMoverDeps, changes: readonly CapChange[]) {
  const set: CapChange[] = [];
  for (const change of changes) {
    try {
      if (await setRunCap(deps.api, change)) {
        set.push(change);
      } else {
        deps.log(
          `Seat mover run caps: ${change.name}'s cap was changed since the read; left alone.`,
        );
      }
    } catch (error) {
      deps.logError(
        `Seat mover run caps: couldn't set ${change.name}'s cap: ${(error as Error).message}`,
      );
    }
  }
  return set;
}

/** Notes this pass's raises and drops those older than an hour. */
async function rememberRaises(deps: SeatMoverDeps, set: readonly CapChange[]) {
  const memory = await deps.memory.get();
  const ids = new Set([
    ...Object.keys(memory.capRaisedAt ?? {}),
    ...set.map((change) => change.agentId),
  ]);
  const next: Record<string, string[]> = {};
  for (const agentId of ids) {
    const raised = set.some((change) => change.agentId === agentId && change.reason === "room");
    const kept = raisesInLastHour(memory, agentId, deps.now);
    const all = raised ? [...kept, deps.now.toISOString()] : kept;
    if (all.length > 0) {
      next[agentId] = all;
    }
  }
  if (JSON.stringify(next) !== JSON.stringify(memory.capRaisedAt ?? {})) {
    await deps.memory.set({ ...memory, capRaisedAt: next });
  }
}

function capComment(changes: readonly CapChange[], mode: "shadow" | "act"): string {
  const head =
    mode === "act" ? "Seat mover set run caps:" : "Seat mover (shadow) would set run caps:";
  return [head, ...changes.map((change) => `- ${capLine(change)}`)].join("\n");
}

async function capShadowReport(deps: SeatMoverDeps, changes: readonly CapChange[]) {
  if (changes.length === 0 || deps.settings.logTask === undefined) {
    return;
  }
  // The seat use moves every minute; only a change of the caps themselves is news.
  const plan = changes
    .map((change) => `${change.agentId}:${change.from}>${change.to}:${change.reason}`)
    .join(",");
  const memory = await deps.memory.get();
  if (memory.lastCapShadow === plan) {
    return;
  }
  await deps.comment(deps.settings.logTask, capComment(changes, "shadow"));
  await deps.memory.set({ ...memory, lastCapShadow: plan });
}
