// The spend guard of a run's container time (requirement `runtime.run-container-spend`, Liam's
// conditions on HAL-18149). Only a deployment Halonic Cloud sells through binds `USAGE`; there a
// run's container starts only after the scope's `UsageObject` reserved its full time cap, and the
// container object settles that one record with the real time once its container has stopped.
//
// It fails closed: with `USAGE` bound and no readable rate, no container starts. A self-deployed
// Worker, with no `USAGE`, runs its containers with no limits, as before.
//
// When the engine's meter runs on the Worker (HAL-16241, HAL-18183), it takes over this record,
// with the same principal and unit, so container time is never counted twice.

import type { UsagePrincipal, UsageRefusal } from "@halonicjs/adapter-cloudflare-durable";
import type { RunContainerSetup } from "@halonicjs/adapter-sandbox-cloudflare-container";
import type { Clock } from "@halonicjs/std";
import { scaledDecimal } from "./decimal-amount.ts";
import { runContainerTimeCapMs, runObjectAlarmLimitMs } from "./run-container-limits.ts";
import type { UsageObjectCalls } from "./usage-meter.ts";

/** The places of the decimals the object keeps cost in: millionths. */
const costDecimals = 6;

/** The variable that gives a second of run container time its price, in the plan's currency. */
export const containerRateName = "RUN_CONTAINER_COST_PER_SECOND";

/** What the guard reads from the Worker's `env`. */
export interface ContainerSpendEnv {
  readonly USAGE?: unknown;
  readonly [containerRateName]?: unknown;
}

/** How a deployment guards its run containers' time. */
export type ContainerSpend =
  | { readonly kind: "unlimited" }
  | { readonly kind: "guarded"; readonly principal: UsagePrincipal }
  | { readonly kind: "misconfigured"; readonly missing: string };

/**
 * The guard of a run object's container: none without `USAGE`, refused when the rate can't be
 * read or the run has no scope to charge, else the run's scope and the member who started it.
 *
 * @param startedBy - the run's starter from the scope's run list, or `null` when it names nobody
 */
export function containerSpendOf(
  env: ContainerSpendEnv,
  scope: string | undefined,
  startedBy: string | null,
): ContainerSpend {
  if (env.USAGE === undefined) return { kind: "unlimited" };
  if (containerRateOf(env) === null) {
    return {
      kind: "misconfigured",
      missing: `This deployment's configuration gives ${containerRateName} no price, so no run container may start.`,
    };
  }
  if (scope === undefined || scope === "") {
    return {
      kind: "misconfigured",
      missing: "This run has no scope to charge its container time to.",
    };
  }
  return { kind: "guarded", principal: { actor: containerActorOf(scope, startedBy), scope } };
}

/**
 * Who a run's container time counts against: the member who started the run, so an
 * organisation's per-member caps cover it (HAL-21756). A run whose row names nobody gets the
 * scope's own id, `acme` in `o/acme`: right for a user's scope, and in an organisation's scope
 * an id its limits don't list, so the reserve is refused with `plan.member.inactive`.
 */
function containerActorOf(scope: string, startedBy: string | null): string {
  if (startedBy !== null && startedBy !== "") return startedBy;
  return scope.slice(scope.indexOf("/") + 1);
}

/** A second's price in millionths of the plan's currency, or `null` when it is missing, unreadable or 0. */
export function containerRateOf(env: ContainerSpendEnv): number | null {
  const rate = scaledDecimal(env[containerRateName], costDecimals);
  return rate === null || rate === 0 ? null : rate;
}

/** What `ms` of container time costs at `rate`: every started second counts in full. */
export function containerCostOf(ms: number, rate: number): number {
  return Math.ceil(ms / 1000) * rate;
}

/** The reservation of a run's container, as the container object keeps it. */
export interface ContainerReservation {
  readonly scope: string;
  readonly id: string;
  readonly rate: number;
  readonly startedAtMs: number;
  readonly settled: boolean;
}

/** The key the container object keeps its reservation under. */
const reservationKey = "containerSpend";

/** What the key holds from a start's check until its reservation is allowed. */
const pendingClaim = { pending: true } as const;

/** The storage of the container object, as far as the guard uses it. */
export interface ContainerSpendStorage {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
}

/** What a {@link ContainerSpendGuard} needs. */
export interface ContainerSpendGuardParts {
  readonly env: ContainerSpendEnv;
  /** The scope's `UsageObject`. */
  usageOf(scope: string): UsageObjectCalls;
  readonly storage: ContainerSpendStorage;
  readonly clock: Clock;
}

/** The guard inside one run container object. */
export class ContainerSpendGuard {
  readonly #parts: ContainerSpendGuardParts;

  constructor(parts: ContainerSpendGuardParts) {
    this.#parts = parts;
  }

  /** Whether the deployment guards its containers' time: it binds `USAGE`. */
  guarded(): boolean {
    return this.#parts.env.USAGE !== undefined;
  }

  /**
   * Reserves the container's full time cap for `principal`, then calls `begin`. A refusal is
   * returned, and `begin` is never called. A `begin` that throws settles the record with the
   * time so far, so a container that never started costs at most its first second; one that
   * throws an `AggregateError` (it couldn't stop the container either) settles nothing.
   *
   * @throws Error when the rate can't be read: no container starts unguarded
   */
  async beginWithinPlan(
    principal: UsagePrincipal,
    setup: RunContainerSetup,
    begin: () => Promise<void>,
  ): Promise<UsageRefusal | null> {
    const rate = containerRateOf(this.#parts.env);
    if (rate === null) throw new Error(`${containerRateName} gives no price for container time.`);
    // The reservation covers the cap, so a container may not be set to run longer.
    if (setup.deadlineMs > this.#parts.clock.now().getTime() + runContainerTimeCapMs) {
      throw new Error(`Run ${setup.runId}'s deadline is past its container's time cap.`);
    }
    // A second start, such as a retried alarm's, must never overwrite the first one's
    // reservation: its own failure would then settle the running container at about 0 s. The
    // claim is written before `reserve`, whose call lets another start in, so only one passes.
    // It is never taken back, so a run whose reserve failed or was refused never starts.
    if ((await this.#parts.storage.get(reservationKey)) !== undefined) {
      throw new Error(
        `The container of run ${setup.runId} was reserved before; it never starts again.`,
      );
    }
    await this.#parts.storage.put(reservationKey, pendingClaim);
    const { scope } = principal;
    const runId = runIdOfContainer(scope, setup.runId);
    const id = `container:${runId}`;
    const answer = await this.#parts.usageOf(scope).reserve(principal, {
      id,
      runId,
      max: { harnessMs: runContainerTimeCapMs, cost: containerCostOf(runContainerTimeCapMs, rate) },
      // Held past the container's cap, so the alarm at its deadline settles before it runs out.
      timeLimitMs: runObjectAlarmLimitMs,
    });
    if (!answer.allowed) return answer.refusal;
    const startedAtMs = this.#parts.clock.now().getTime();
    const reservation: ContainerReservation = { scope, id, rate, startedAtMs, settled: false };
    await this.#parts.storage.put(reservationKey, reservation);
    try {
      await begin();
    } catch (error) {
      // An `AggregateError` means the start failed and so did the stop after it: the container
      // may still run, so the full cap stays the charge until its end or alarm settles it.
      if (error instanceof AggregateError) throw error;
      await this.settle();
      throw error;
    }
    return null;
  }

  /**
   * Charges the record the real time from the start until now: the container has stopped. The
   * object takes one settle per reservation, so only the first stop settles; a later end or
   * alarm changes nothing. Without one, the full cap stays the charge.
   */
  async settle(): Promise<void> {
    const reservation = (await this.#parts.storage.get(reservationKey)) as
      | ContainerReservation
      | typeof pendingClaim
      | undefined;
    // A claim whose reserve hasn't answered, or never was allowed, holds nothing to settle.
    if (reservation === undefined || "pending" in reservation || reservation.settled) return;
    const elapsedMs = Math.max(0, this.#parts.clock.now().getTime() - reservation.startedAtMs);
    const { scope, id, rate } = reservation;
    await this.#parts.usageOf(scope).settle(scope, id, {
      harnessMs: elapsedMs,
      cost: containerCostOf(elapsedMs, rate),
    });
    await this.#parts.storage.put(reservationKey, { ...reservation, settled: true });
  }
}

/**
 * The run the scope's `UsageObject` keeps the container's record under. The container object is
 * named as its run object, the scope's prefix and the run id, such as `u/acme/run_1`
 * (HAL-21409), but the object takes only ids without `/`: the record goes under the bare run id.
 *
 * @throws Error when the container's name isn't a run id under the scope's prefix
 */
function runIdOfContainer(scope: string, containerName: string): string {
  const prefix = `${scope}/`;
  const runId = containerName.startsWith(prefix) ? containerName.slice(prefix.length) : "";
  if (runId === "" || runId.includes("/")) {
    throw new Error(`The container ${containerName} isn't a run of the scope ${scope}.`);
  }
  return runId;
}
