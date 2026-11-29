import type {
  SettleOutcome,
  UsageAmounts,
  UsageAnswer,
  UsagePrincipal,
  UsageRefusal,
} from "@halonicjs/adapter-cloudflare-durable";
import type { RunContainerSetup } from "@halonicjs/adapter-sandbox-cloudflare-container";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { RunContainerObject } from "./run-container-object.ts";
import type { UsageObjectCalls } from "./usage-meter.ts";

const refusal: UsageRefusal = { code: "plan.none" };
const acme: UsagePrincipal = { actor: "acme", scope: "u/acme" };

/** The scope's `UsageObject` behind a `USAGE` namespace, keeping what it was asked. */
function usageNamespace(answer: UsageRefusal | null) {
  const asked: string[] = [];
  const settled: UsageAmounts[] = [];
  const object: Partial<UsageObjectCalls> = {
    reserve: async (principal, step): Promise<UsageAnswer> => {
      asked.push(`reserve ${principal.scope} ${step.id}`);
      return answer === null ? { allowed: true } : { allowed: false, refusal: answer };
    },
    settle: async (scope, id, used): Promise<SettleOutcome> => {
      asked.push(`settle ${scope} ${id}`);
      settled.push(used);
      return "settled";
    },
  };
  const USAGE = { idFromName: (name: string) => name, get: () => object };
  return { USAGE, asked, settled };
}

/** A Durable Object's `ctx` with a container that records its starts and stops. */
function objectContext() {
  const container = { started: 0, destroyed: 0, running: false, destroyFails: false };
  const stored = new Map<string, unknown>();
  const ctx = {
    // Named as its scoped run object (HAL-21409); the record goes under the bare run id.
    id: { name: "u/acme/run_1" },
    storage: {
      get: async (key: string) => stored.get(key),
      put: async (key: string, value: unknown) => void stored.set(key, value),
      setAlarm: async () => undefined,
      deleteAlarm: async () => undefined,
    },
    container: {
      get running() {
        return container.running;
      },
      start: () => {
        container.started += 1;
        container.running = true;
      },
      destroy: async () => {
        if (container.destroyFails) throw new Error("The container didn't stop.");
        container.destroyed += 1;
        container.running = false;
      },
      interceptOutboundHttp: async () => undefined,
      interceptOutboundHttps: async () => undefined,
      exec: async () => {
        throw new Error("The test's container runs nothing.");
      },
    },
    exports: { ContainerOutbound: () => ({}) },
  };
  return { ctx: ctx as unknown as DurableObjectState, container };
}

const setup: RunContainerSetup = {
  runId: "u/acme/run_1",
  deadlineMs: Date.now() + 10 * 60_000,
  env: {},
  bridgeHost: null,
  allowedSites: [],
};

const RUN = {
  idFromName: (name: string) => name,
  get: () => ({ revokeBridge: async () => undefined }),
};

verifies("runtime.run-container-spend", () => {
  it("starts the container only after the plan reserved its time, and settles it once", async () => {
    const usage = usageNamespace(null);
    const { ctx, container } = objectContext();
    const env = { RUN, USAGE: usage.USAGE, RUN_CONTAINER_COST_PER_SECOND: "0.0002" };
    const object = new RunContainerObject(ctx, env as never);

    await expect(object.begin(setup)).rejects.toThrow(/only within a plan/);
    expect(await object.beginWithinPlan(acme, setup)).toBeNull();
    await expect(object.end("run_2")).rejects.toThrow(/another run/);
    await object.end("u/acme/run_1");
    await object.alarm();

    expect(container.started).toBe(1);
    expect(usage.asked).toEqual([
      "reserve u/acme container:run_1",
      "settle u/acme container:run_1",
    ]);
    expect(usage.settled).toHaveLength(1);
  });

  it("answers the plan's refusal and starts no container", async () => {
    const usage = usageNamespace(refusal);
    const { ctx, container } = objectContext();
    const env = { RUN, USAGE: usage.USAGE, RUN_CONTAINER_COST_PER_SECOND: "0.0002" };
    const object = new RunContainerObject(ctx, env as never);

    expect(await object.beginWithinPlan(acme, setup)).toEqual(refusal);

    expect(container.started).toBe(0);
    expect(usage.asked).toEqual(["reserve u/acme container:run_1"]);
  });

  it("settles at the deadline alarm when the run never ended", async () => {
    const usage = usageNamespace(null);
    const { ctx, container } = objectContext();
    const env = { RUN, USAGE: usage.USAGE, RUN_CONTAINER_COST_PER_SECOND: "0.0002" };
    const object = new RunContainerObject(ctx, env as never);

    await object.beginWithinPlan(acme, setup);
    await object.alarm();

    expect(container.destroyed).toBe(1);
    expect(usage.asked).toEqual([
      "reserve u/acme container:run_1",
      "settle u/acme container:run_1",
    ]);
  });

  it.each([
    ["an end", (object: RunContainerObject) => object.end("u/acme/run_1")],
    ["an alarm", (object: RunContainerObject) => object.alarm()],
  ])("settles nothing when %s can't stop the container", async (_, stop) => {
    const usage = usageNamespace(null);
    const { ctx, container } = objectContext();
    const env = { RUN, USAGE: usage.USAGE, RUN_CONTAINER_COST_PER_SECOND: "0.0002" };
    const object = new RunContainerObject(ctx, env as never);

    await object.beginWithinPlan("u/acme", setup);
    container.destroyFails = true;
    await expect(stop(object)).rejects.toThrow();

    expect(usage.asked).toEqual(["reserve u/acme container:run_1"]);
  });

  it("refuses another run's setup before it claims the container or asks the plan", async () => {
    const usage = usageNamespace(null);
    const { ctx, container } = objectContext();
    const env = { RUN, USAGE: usage.USAGE, RUN_CONTAINER_COST_PER_SECOND: "0.0002" };
    const object = new RunContainerObject(ctx, env as never);

    await expect(
      object.beginWithinPlan("u/acme", { ...setup, runId: "u/acme/run_2" }),
    ).rejects.toThrow(/another run/);
    expect(usage.asked).toEqual([]);

    expect(await object.beginWithinPlan("u/acme", setup)).toBeNull();
    expect(container.started).toBe(1);
  });

  it("starts the container with a plain begin where USAGE isn't bound", async () => {
    const { ctx, container } = objectContext();
    const object = new RunContainerObject(ctx, { RUN } as never);

    await object.begin(setup);
    await object.end("u/acme/run_1");

    expect(container.started).toBe(1);
  });
});
