import type {
  SettleOutcome,
  StepReservation,
  UsageAmounts,
  UsageAnswer,
  UsagePrincipal,
  UsageRefusal,
} from "@halonicjs/adapter-cloudflare-durable";
import type { RunContainerSetup } from "@halonicjs/adapter-sandbox-cloudflare-container";
import { isSandboxPlanRefusal } from "@halonicjs/engine";
import type { SandboxProfile } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import {
  type ContainerSpendEnv,
  ContainerSpendGuard,
  containerCostOf,
  containerSpendOf,
} from "./container-spend.ts";
import { runContainerTimeCapMs } from "./run-container-limits.ts";
import type { UsageObjectCalls } from "./usage-meter.ts";
import { type RunContainerStub, runContainerSandbox } from "./worker-harnesses.ts";

const startMs = Date.parse("2026-11-29T09:00:00.000Z");

/** A clock the test moves on by hand. */
function handClock() {
  let nowMs = startMs;
  return { now: () => new Date(nowMs), advance: (ms: number) => (nowMs += ms) };
}

/** Acme's plan: 0.0002 EUR a second, so 200 millionths. */
const guardedEnv: ContainerSpendEnv = { USAGE: {}, RUN_CONTAINER_COST_PER_SECOND: "0.0002" };

const costRefusal: UsageRefusal = {
  code: "plan.cost",
  unit: "cost",
  used: 4_500_000,
  limit: 5_000_000,
  needed: 168_000,
  left: 0,
  resetsAt: Date.parse("2026-12-01T00:00:00.000Z"),
};

const acme: UsagePrincipal = { actor: "acme", scope: "u/acme" };

/** A scope's `UsageObject` that keeps one record per id, as the real one does. */
function usageObject(
  refusal: UsageRefusal | null | ((actor: string) => UsageRefusal | null) = null,
) {
  const reserved: { principal: UsagePrincipal; step: StepReservation }[] = [];
  const records = new Map<string, UsageAmounts>();
  const calls: UsageObjectCalls = {
    check: async () => ({ allowed: true }),
    reserve: async (principal, step): Promise<UsageAnswer> => {
      // The real object's `checkIds`: an id, a run id or an actor with a `/` throws.
      for (const value of [step.id, step.runId, principal.actor]) {
        if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(value)) throw new RangeError(`${value} isn't an id.`);
      }
      reserved.push({ principal, step });
      const refused = typeof refusal === "function" ? refusal(principal.actor) : refusal;
      if (refused !== null) return { allowed: false, refusal: refused };
      records.set(step.id, step.max);
      return { allowed: true };
    },
    settle: async (_scope, id, used): Promise<SettleOutcome> => {
      if (!records.has(id)) return "unknown";
      records.set(id, used);
      return "settled";
    },
    record: async () => undefined,
    stopRunning: async () => undefined,
  };
  return { calls, reserved, records };
}

function guardOf(env: ContainerSpendEnv, usage: UsageObjectCalls, clock = handClock()) {
  const stored = new Map<string, unknown>();
  const guard = new ContainerSpendGuard({
    env,
    usageOf: () => usage,
    storage: {
      get: async (key) => stored.get(key),
      put: async (key, value) => void stored.set(key, value),
    },
    clock,
  });
  return { guard, clock };
}

// A scoped run's container is named as its run object, under the scope's prefix (HAL-21409).
const setup: RunContainerSetup = {
  runId: "u/acme/run_1",
  deadlineMs: startMs + runContainerTimeCapMs,
  env: {},
  bridgeHost: null,
  allowedSites: [],
};

const profile = {
  timeLimitMs: runContainerTimeCapMs,
  env: {},
  network: { bridge: null, allowedSites: [] },
} as unknown as SandboxProfile;

/** A run container object that records each call. */
function containerObject(answer: UsageRefusal | null): RunContainerStub & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    available: async () => true,
    begin: async () => void calls.push("begin"),
    beginWithinPlan: async () => {
      calls.push("beginWithinPlan");
      return answer;
    },
    exec: async () => {
      throw new Error("The test's container runs nothing.");
    },
    end: async () => void calls.push("end"),
  };
}

verifies("runtime.run-container-spend", () => {
  describe("the run container's spend guard", () => {
    it("fails the step with the plan's code when the reserve is refused, and never begins", async () => {
      const usage = usageObject(costRefusal);
      const { guard } = guardOf(guardedEnv, usage.calls);
      const begun: string[] = [];

      const refusal = await guard.beginWithinPlan(acme, setup, async () => {
        begun.push("begin");
      });
      const container = containerObject(refusal);
      const sandbox = runContainerSandbox("u/acme/run_1", container, {
        kind: "guarded",
        principal: acme,
      });
      const opened = sandbox.open(profile);

      await expect(opened).rejects.toSatisfy(isSandboxPlanRefusal);
      await expect(opened).rejects.toMatchObject({
        kind: "limit_reached",
        failureCause: { code: "plan.cost" },
      });
      expect(begun).toEqual([]);
      expect(container.calls).toEqual(["beginWithinPlan"]);
      expect(usage.reserved).toEqual([
        {
          principal: { actor: "acme", scope: "u/acme" },
          step: {
            id: "container:run_1",
            runId: "run_1",
            max: { harnessMs: runContainerTimeCapMs, cost: 840 * 200 },
            timeLimitMs: 15 * 60_000,
          },
        },
      ]);
    });

    it("charges an organisation's run to the member who started it, so a member at their cap is refused", async () => {
      // HAL-21756: eu_bob has used their share of the organisation's plan; eu_ann hasn't.
      const memberRefusal: UsageRefusal = { ...costRefusal, code: "plan.member.cost" };
      const usage = usageObject((actor) => (actor === "eu_bob" ? memberRefusal : null));
      const spendOf = (startedBy: string) => containerSpendOf(guardedEnv, "o/acme", startedBy);
      const bobsRun = { ...setup, runId: "o/acme/run_1" };
      const annsRun = { ...setup, runId: "o/acme/run_2" };

      const bob = spendOf("eu_bob");
      const ann = spendOf("eu_ann");
      if (bob.kind !== "guarded" || ann.kind !== "guarded") throw new Error("Not guarded.");
      const refused = await guardOf(guardedEnv, usage.calls).guard.beginWithinPlan(
        bob.principal,
        bobsRun,
        async () => undefined,
      );
      const allowed = await guardOf(guardedEnv, usage.calls).guard.beginWithinPlan(
        ann.principal,
        annsRun,
        async () => undefined,
      );

      expect(refused).toEqual(memberRefusal);
      expect(allowed).toBeNull();
      expect(usage.reserved.map(({ principal }) => principal)).toEqual([
        { actor: "eu_bob", scope: "o/acme" },
        { actor: "eu_ann", scope: "o/acme" },
      ]);
    });

    it("gives an organisation's run whose row names nobody the scope's own id, which its limits don't list", () => {
      expect(containerSpendOf(guardedEnv, "o/acme", null)).toEqual({
        kind: "guarded",
        principal: { actor: "acme", scope: "o/acme" },
      });
    });

    it.each([
      ["no rate", { USAGE: {} }],
      ["a rate that isn't a decimal", { USAGE: {}, RUN_CONTAINER_COST_PER_SECOND: "cheap" }],
      ["a rate of 0", { USAGE: {}, RUN_CONTAINER_COST_PER_SECOND: "0" }],
    ])("refuses the step with USAGE bound and %s, and starts no container", async (_, env) => {
      const container = containerObject(null);
      const sandbox = runContainerSandbox(
        "u/acme/run_1",
        container,
        containerSpendOf(env, "u/acme", null),
      );

      expect(await sandbox.check()).toMatchObject({ ok: false, reason: "not-offered" });
      expect(container.calls).toEqual([]);
      const usage = usageObject();
      await expect(
        guardOf(env, usage.calls).guard.beginWithinPlan(acme, setup, async () => undefined),
      ).rejects.toThrow(/no price/);
      expect(usage.reserved).toEqual([]);
    });

    it("keeps one record for the run, settled at its end with the time it ran; two alarms after change nothing", async () => {
      const usage = usageObject();
      const { guard, clock } = guardOf(guardedEnv, usage.calls);
      await guard.beginWithinPlan(acme, setup, async () => undefined);

      clock.advance(125_400);
      await guard.settle();
      clock.advance(60_000);
      await guard.settle();
      await guard.settle();

      expect([...usage.records]).toEqual([
        ["container:run_1", { harnessMs: 125_400, cost: containerCostOf(125_400, 200) }],
      ]);
      expect(containerCostOf(125_400, 200)).toBe(126 * 200);
    });

    it("runs without limits and reserves nothing where USAGE isn't bound", async () => {
      const spend = containerSpendOf({}, "u/acme", null);
      const container = containerObject(null);
      const sandbox = runContainerSandbox("u/acme/run_1", container, spend);

      expect(spend).toEqual({ kind: "unlimited" });
      expect(await sandbox.check()).toMatchObject({ ok: true });
      await sandbox.open(profile);
      expect(container.calls).toEqual(["begin"]);
    });

    it("refuses a run with no scope to charge where USAGE is bound", () => {
      expect(containerSpendOf(guardedEnv, undefined, null)).toMatchObject({
        kind: "misconfigured",
      });
      expect(containerSpendOf(guardedEnv, "", null)).toMatchObject({ kind: "misconfigured" });
    });

    it("settles nothing when the start and the stop after it both failed: the container may run", async () => {
      const usage = usageObject();
      const { guard, clock } = guardOf(guardedEnv, usage.calls);

      const start = guard.beginWithinPlan("u/acme", setup, async () => {
        clock.advance(2_000);
        throw new AggregateError([new Error("start"), new Error("stop")], "failed both");
      });

      await expect(start).rejects.toThrow(/failed both/);
      expect(usage.records.get("container:run_1")).toEqual({
        harnessMs: runContainerTimeCapMs,
        cost: containerCostOf(runContainerTimeCapMs, 200),
      });
    });

    it("refuses a second start while the first one's reservation is held, and keeps that one", async () => {
      const usage = usageObject();
      const { guard, clock } = guardOf(guardedEnv, usage.calls);
      await guard.beginWithinPlan(acme, setup, async () => undefined);
      clock.advance(300_000);

      const again = guard.beginWithinPlan(acme, setup, async () => {
        throw new Error("The container of run run_1 was started before.");
      });

      await expect(again).rejects.toThrow(/reserved before/);
      expect(usage.reserved).toHaveLength(1);
      expect(usage.records.get("container:run_1")).toEqual({
        harnessMs: runContainerTimeCapMs,
        cost: containerCostOf(runContainerTimeCapMs, 200),
      });
      await guard.settle();
      expect(usage.records.get("container:run_1")).toEqual({
        harnessMs: 300_000,
        cost: 300 * 200,
      });
    });

    it("lets one of two concurrent starts reserve; the other never settles the held record", async () => {
      const usage = usageObject();
      let reserving = false;
      let release: () => void = () => undefined;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      const calls: UsageObjectCalls = {
        ...usage.calls,
        reserve: async (principal, step) => {
          reserving = true;
          await held;
          return usage.calls.reserve(principal, step);
        },
      };
      const { guard, clock } = guardOf(guardedEnv, calls);

      const first = guard.beginWithinPlan(acme, setup, async () => undefined);
      // The object's input gate lets the second start in only once the first awaits `reserve`.
      await expect.poll(() => reserving).toBe(true);
      const second = guard.beginWithinPlan(acme, setup, async () => {
        throw new Error("The container of run run_1 was started before.");
      });

      await expect(second).rejects.toThrow(/reserved before/);
      release();
      expect(await first).toBeNull();
      clock.advance(90_000);
      await guard.settle();
      expect(usage.reserved).toHaveLength(1);
      expect(usage.records.get("container:run_1")).toEqual({ harnessMs: 90_000, cost: 90 * 200 });
    });

    it("refuses a deadline past the container's time cap, reserving nothing", async () => {
      const usage = usageObject();
      const { guard } = guardOf(guardedEnv, usage.calls);
      const tooLate = { ...setup, deadlineMs: setup.deadlineMs + 1 };

      await expect(guard.beginWithinPlan(acme, tooLate, async () => undefined)).rejects.toThrow(
        /past its container's time cap/,
      );
      expect(usage.reserved).toEqual([]);
    });

    it.each([
      ["another scope's run", "u/other/run_1"],
      ["an unscoped run", "run_1"],
      ["a name below a run", "u/acme/run_1/x"],
    ])("starts no container and reserves nothing for %s", async (_, runId) => {
      const usage = usageObject();
      const { guard } = guardOf(guardedEnv, usage.calls);
      const begun: string[] = [];

      const started = guard.beginWithinPlan(acme, { ...setup, runId }, async () => {
        begun.push("begin");
      });

      await expect(started).rejects.toThrow(/isn't a run of the scope u\/acme/);
      expect(usage.reserved).toEqual([]);
      expect(begun).toEqual([]);
    });

    it("settles the time so far when the container fails to start", async () => {
      const usage = usageObject();
      const { guard, clock } = guardOf(guardedEnv, usage.calls);

      const started = guard.beginWithinPlan(acme, setup, async () => {
        clock.advance(2_500);
        throw new Error("the container didn't start");
      });

      await expect(started).rejects.toThrow(/didn't start/);
      expect(guard.guarded()).toBe(true);
      expect(usage.records.get("container:run_1")).toEqual({ harnessMs: 2_500, cost: 3 * 200 });
    });
  });
});
