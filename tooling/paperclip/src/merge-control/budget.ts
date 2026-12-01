/**
 * Merge control's GitHub call budget (HAL-17913). On 24 Nov the Merger's
 * account hit GitHub's 5,000 calls an hour and its passes stopped for
 * 45 minutes. Reads go out on the read-only App token (`githubToken`) and
 * writes on the queue credential, each with its own GitHub limit, so each
 * is counted against its own hourly budget. GitHub keeps REST and GraphQL
 * as separate limits (HAL-18132), so each identity tracks both pools. When
 * one runs low the pass degrades instead of stopping: it waits longer before
 * the next pass, and a low REST pool for reads also skips the REST reads
 * only shadow mode needs.
 */

/** The two identities a pass calls GitHub as. */
export type Identity = "read" | "write";

/** GitHub's two separate rate limits. */
export type Pool = "rest" | "graphql";

export const pools: readonly Pool[] = ["rest", "graphql"];

const poolNames: Record<Pool, string> = { rest: "REST", graphql: "GraphQL" };

/** One pool's limit as GitHub last named it. */
export interface PoolLimit {
  /** The lowest remaining GitHub named in a header or `rateLimit`, or null. */
  readonly remaining: number | null;
  /** When that limit resets, ISO, or null. */
  readonly resetAt: string | null;
}

/** What one pass saw for one identity. */
export interface PassCalls {
  /** Requests GitHub received; cache hits and 304 answers aren't counted. */
  readonly calls: number;
  /** `calls` by pool; absent when the split isn't known. */
  readonly byPool?: Readonly<Record<Pool, number>>;
  readonly rest: PoolLimit;
  readonly graphql: PoolLimit;
}

/** One identity's use in the current UTC hour, kept between passes. */
export interface IdentityUsage {
  /** The UTC hour it counts, `2026-11-25T03`. */
  readonly hour: string;
  readonly calls: number;
  /** `calls` by pool; absent in state an older version stored, then each pool counts all of them. */
  readonly byPool?: Readonly<Record<Pool, number>>;
  /** Absent in state an older version stored: that pool counts as unknown. */
  readonly rest?: PoolLimit;
  readonly graphql?: PoolLimit;
}

/** What the pass keeps of the budget in its stored state. */
export interface StoredBudget {
  readonly read: IdentityUsage;
  readonly write: IdentityUsage;
  /** Degraded passes wait until then; null: the next pass runs. */
  readonly skipUntil: string | null;
}

/** One identity's hourly budget and the remaining count below which the pass degrades. */
export interface IdentityBudget {
  readonly perHour: number;
  readonly lowAt: number;
}

/** The budget's settings, from the board's plugin settings. */
export interface BudgetSettings {
  readonly read: IdentityBudget;
  readonly write: IdentityBudget;
  /** Minutes a degraded pass waits before the next one. */
  readonly degradedIntervalMinutes: number;
}

/**
 * Defaults well under GitHub's limits: the App's 15,000 an hour for reads,
 * the queue credential's 5,000 for writes.
 */
export const defaultBudget: BudgetSettings = {
  read: { perHour: 12_000, lowAt: 1_000 },
  write: { perHour: 3_500, lowAt: 350 },
  degradedIntervalMinutes: 5,
};

/** A pool GitHub named no limit for. */
export const unknownLimit: PoolLimit = { remaining: null, resetAt: null };

/** No calls yet. */
export const noCalls: PassCalls = {
  calls: 0,
  byPool: { rest: 0, graphql: 0 },
  rest: unknownLimit,
  graphql: unknownLimit,
};

/**
 * The longest a degraded pass waits, whatever GitHub's `retry-after` or reset
 * says: a wrong or hostile header can't stop merge control for longer.
 */
export const maxWaitMinutes = 60;

/**
 * When GitHub allows the next call, ISO, from its `retry-after` seconds,
 * kept between now and `maxWaitMinutes` ahead: an absurd header would
 * otherwise make an invalid date that throws.
 */
export function retryAt(now: number, retryAfterSeconds: number): string {
  const seconds = Math.min(Math.max(retryAfterSeconds, 0), maxWaitMinutes * 60);
  return new Date(now + seconds * 1000).toISOString();
}

function hourOf(now: Date): string {
  return now.toISOString().slice(0, 13);
}

/** Adds a pass's calls to the hour's, starting a new count in a new UTC hour. */
export function addCalls(
  usage: IdentityUsage | undefined,
  pass: PassCalls,
  now: Date,
): IdentityUsage {
  const hour = hourOf(now);
  const before = usage?.hour === hour ? usage : undefined;
  const limit = (pool: Pool): PoolLimit => ({
    remaining: pass[pool].remaining ?? before?.[pool]?.remaining ?? null,
    resetAt: pass[pool].resetAt ?? before?.[pool]?.resetAt ?? null,
  });
  // The split is kept only while every count added to it was split.
  const beforeByPool = before === undefined ? noCalls.byPool : before.byPool;
  const byPool =
    beforeByPool === undefined || pass.byPool === undefined
      ? undefined
      : {
          rest: beforeByPool.rest + pass.byPool.rest,
          graphql: beforeByPool.graphql + pass.byPool.graphql,
        };
  return {
    hour,
    calls: (before?.calls ?? 0) + pass.calls,
    ...(byPool === undefined ? {} : { byPool }),
    rest: limit("rest"),
    graphql: limit("graphql"),
  };
}

/**
 * What is left in one pool: the budget less this hour's calls to that pool,
 * or less if GitHub says so. Without the split by pool it keeps the safe
 * side and counts every call this hour against each pool.
 */
export function remainingOf(usage: IdentityUsage, budget: IdentityBudget, pool: Pool): number {
  const own = Math.max(0, budget.perHour - (usage.byPool?.[pool] ?? usage.calls));
  const github = usage[pool]?.remaining ?? null;
  return github === null ? own : Math.min(own, github);
}

/** When a pool resets: GitHub's reset when it named one, else the next UTC hour. */
export function resetOf(usage: IdentityUsage, pool: Pool): string {
  const resetAt = usage[pool]?.resetAt ?? null;
  if (resetAt !== null) {
    return resetAt;
  }
  return new Date(Date.parse(`${usage.hour}:00:00Z`) + 60 * 60_000).toISOString();
}

/** The identity's pools whose remaining budget is under its threshold. */
export function lowPools(
  usage: IdentityUsage | undefined,
  budget: IdentityBudget,
  now: Date,
): Pool[] {
  if (usage === undefined || usage.hour !== hourOf(now)) {
    return [];
  }
  return pools.filter((pool) => remainingOf(usage, budget, pool) < budget.lowAt);
}

/** Whether one pool of the identity is under its threshold. */
export function isLow(
  usage: IdentityUsage | undefined,
  budget: IdentityBudget,
  now: Date,
  pool: Pool,
): boolean {
  return lowPools(usage, budget, now).includes(pool);
}

/** The result of a pass's budget: what it keeps, whether it degraded, and its summary. */
export interface PassBudget {
  readonly stored: StoredBudget;
  readonly degraded: boolean;
  readonly summary: string;
}

function identityText(
  name: string,
  pass: PassCalls,
  usage: IdentityUsage,
  budget: IdentityBudget,
): string {
  const left = pools.map((pool) => {
    const reset = resetOf(usage, pool).slice(11, 16);
    return `${poolNames[pool]} ${remainingOf(usage, budget, pool)} of ${budget.perHour}/h left, resets ${reset} UTC`;
  });
  return `${name} ${pass.calls} this pass, ${left.join(", ")}`;
}

function lowText(name: string, low: readonly Pool[]): string[] {
  return low.length === 0 ? [] : [`${name} ${low.map((pool) => poolNames[pool]).join(" and ")}`];
}

/** Why a pass is forced to degrade, and the earliest time GitHub allows the next one. */
export interface Forced {
  readonly why: string;
  /** From GitHub's `retry-after`, ISO; the next pass waits at least until then. */
  readonly notBefore?: string;
}

/**
 * Adds a pass's reads and writes to the stored budget. A pool of either
 * identity under its threshold degrades the pass; a degraded pass, or one
 * that was `forced` (a refused token, GitHub's own limit), delays the next
 * pass.
 */
export function passBudget(
  before: StoredBudget | undefined,
  calls: { readonly read: PassCalls; readonly write: PassCalls },
  settings: BudgetSettings,
  now: Date,
  forced?: Forced,
): PassBudget {
  const read = addCalls(before?.read, calls.read, now);
  const write = addCalls(before?.write, calls.write, now);
  const low = [
    ...lowText("reads", lowPools(read, settings.read, now)),
    ...lowText("writes", lowPools(write, settings.write, now)),
  ];
  const why = forced?.why ?? (low.length > 0 ? `${low.join(", ")} low` : undefined);
  const interval = now.getTime() + settings.degradedIntervalMinutes * 60_000;
  const latest = Math.max(interval, now.getTime() + maxWaitMinutes * 60_000);
  const notBefore = Date.parse(forced?.notBefore ?? "") || 0;
  const skipUntil =
    why === undefined
      ? null
      : new Date(Math.min(latest, Math.max(interval, notBefore))).toISOString();
  const texts = [
    identityText("reads", calls.read, read, settings.read),
    identityText("writes", calls.write, write, settings.write),
  ];
  const degraded =
    why === undefined ? "" : `; degraded (${why}), next pass after ${skipUntil?.slice(11, 16)} UTC`;
  return {
    stored: { read, write, skipUntil },
    degraded: why !== undefined,
    summary: `GitHub budget: ${texts.join("; ")}${degraded}`,
  };
}

function positive(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : fallback;
}

/** Reads the budget from merge control's settings; a missing or odd value keeps the default. */
export function readBudgetSettings(section: Readonly<Record<string, unknown>>): BudgetSettings {
  return {
    read: {
      perHour: positive(section["readBudgetPerHour"], defaultBudget.read.perHour),
      lowAt: positive(section["readLowAt"], defaultBudget.read.lowAt),
    },
    write: {
      perHour: positive(section["writeBudgetPerHour"], defaultBudget.write.perHour),
      lowAt: positive(section["writeLowAt"], defaultBudget.write.lowAt),
    },
    degradedIntervalMinutes: positive(
      section["degradedIntervalMinutes"],
      defaultBudget.degradedIntervalMinutes,
    ),
  };
}
