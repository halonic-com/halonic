import {
  effectiveToolScriptLimits,
  type ToolScriptIsolate,
  type ToolScriptIsolateResult,
  type ToolScriptLimits,
  toolScriptDefaultLimits,
  toolScriptMessageCharacters,
  toolScriptSecretHandle,
} from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { createWebWorkerToolScriptIsolate, workerKillGraceMs } from "./index.ts";
import { inProcessWorker, StandInWorker, scriptedWorker } from "./test/stand-in-worker.spec.ts";
import { workerIsolate } from "./worker-isolate.ts";
import { type StartWorker, workerStartLimitMs } from "./worker-run.ts";

const agent = toolScriptDefaultLimits.agent;
const entry = new URL("https://acme.test/toolscript-worker.js");

/** An isolate whose workers are made by `start`, keeping each one. */
function standIn(start: StartWorker, options: { maxWorkers?: number; startLimitMs?: number } = {}) {
  const workers: StandInWorker[] = [];
  const isolate = workerIsolate(options, {
    entry,
    startWorker: (url) => {
      const worker = start(url) as StandInWorker;
      workers.push(worker);
      return worker;
    },
    startLimitMs: options.startLimitMs ?? workerStartLimitMs,
  });
  return { isolate, workers };
}

function run(
  isolate: ToolScriptIsolate,
  code: string,
  options: { limits?: Partial<ToolScriptLimits>; signal?: AbortSignal; input?: unknown } = {},
): Promise<ToolScriptIsolateResult> {
  return isolate.run({
    runId: `acme-${crypto.randomUUID()}`,
    code,
    input: (options.input ?? null) as never,
    functions: {},
    limits: effectiveToolScriptLimits(isolate.limits, options.limits),
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  });
}

describe("createWebWorkerToolScriptIsolate", () => {
  verifies("toolscript-quickjs-web.worker-isolate", () => {
    it("runs a script in a worker at the given URL with the agent limits and gives its output", async () => {
      const { isolate, workers } = standIn(inProcessWorker);
      expect(isolate.limits).toEqual(agent);
      const result = await run(isolate, "export function run(ctx) { return ctx.input.n + 1; }", {
        input: { n: 41 },
      });
      expect(result).toEqual({ ok: true, output: 42, log: [], limits: agent });
      expect(workers.map((worker) => worker.terminated)).toEqual([true]);
    });

    it("refuses host functions and secret handles before any worker starts", async () => {
      const { isolate, workers } = standIn(scriptedWorker);
      const withFunctions = await isolate.run({
        runId: "acme-1",
        code: "export function run() { return 1; }",
        input: null,
        functions: { acme: { ping: async () => null } },
        limits: agent,
      });
      expect(withFunctions).toMatchObject({
        ok: false,
        reason: "toolscript.failed",
        message: "This isolate takes no host functions.",
      });
      const withHandle = await run(isolate, "block", {
        input: { token: toolScriptSecretHandle("acme") },
      });
      expect(withHandle).toMatchObject({ ok: false, reason: "toolscript.bad-input" });
      expect(workers).toEqual([]);
    });

    it("terminates a worker that never answers at its CPU limit plus the grace", async () => {
      const { isolate, workers } = standIn(scriptedWorker);
      const cpuMs = 100;
      const startedAt = performance.now();
      const result = await run(isolate, "block", { limits: { cpuMs } });
      expect(result).toEqual({
        ok: false,
        reason: "limit.cpu",
        log: [],
        limits: { ...agent, cpuMs },
      });
      expect(performance.now() - startedAt).toBeGreaterThanOrEqual(cpuMs + workerKillGraceMs);
      expect(workers[0]?.terminated).toBe(true);
    });

    it("terminates a worker at its wall clock", async () => {
      const { isolate, workers } = standIn(scriptedWorker);
      const result = await run(isolate, "block", { limits: { cpuMs: 1_000, wallClockMs: 50 } });
      expect(result).toMatchObject({ ok: false, reason: "limit.wall-clock" });
      expect(workers[0]?.terminated).toBe(true);
    });

    it("terminates a running worker with toolscript.cancelled when its signal aborts", async () => {
      const cancel = new AbortController();
      const { isolate, workers } = standIn((url) => {
        // Aborts once the worker has said it started, so the run is under way.
        const worker = scriptedWorker(url) as StandInWorker;
        worker.addEventListener("message", () => cancel.abort(), { once: true });
        return worker;
      });
      const result = await run(isolate, "block", { signal: cancel.signal });
      expect(result).toMatchObject({ ok: false, reason: "toolscript.cancelled" });
      expect(workers[0]?.terminated).toBe(true);
    });

    it("answers toolscript.failed for a worker error, an unreadable message or no start, without its text", async () => {
      for (const behaviour of ["error", "messageerror"]) {
        const { isolate, workers } = standIn(scriptedWorker);
        const result = await run(isolate, behaviour);
        expect(result, behaviour).toMatchObject({ ok: false, reason: "toolscript.failed" });
        expect(JSON.stringify(result), behaviour).not.toContain("acme-internal");
        expect(workers[0]?.terminated, behaviour).toBe(true);
      }
      const never = standIn(scriptedWorker, { startLimitMs: 50 });
      expect(await run(never.isolate, "never-start")).toMatchObject({
        ok: false,
        reason: "toolscript.failed",
      });
      expect(never.workers[0]?.terminated).toBe(true);
    });
  });

  verifies("toolscript-quickjs-web.parent-checks", () => {
    it("answers toolscript.failed for a result that isn't the right shape or protocol", async () => {
      for (const behaviour of ["malformed", "unknown"]) {
        const result = await run(standIn(scriptedWorker).isolate, behaviour);
        expect(result, behaviour).toEqual({
          ok: false,
          reason: "toolscript.failed",
          log: [],
          limits: agent,
        });
      }
    });

    it("measures the output itself and refuses one over outputBytes, whatever the worker says", async () => {
      const result = await run(standIn(scriptedWorker).isolate, "oversized");
      expect(result).toEqual({ ok: false, reason: "limit.output", log: [], limits: agent });
    });

    it("refuses a message longer than the cut", async () => {
      const result = await run(standIn(scriptedWorker).isolate, "long-message");
      expect(result).toMatchObject({ ok: false, reason: "toolscript.failed" });
    });

    it("passes the isolate's own cut of a long error message on", async () => {
      const result = await run(
        standIn(inProcessWorker).isolate,
        'export function run() { throw new Error("x".repeat(1000)); }',
      );
      expect(!result.ok && result.message).toHaveLength(toolScriptMessageCharacters);
    });
  });

  verifies("toolscript-quickjs-web.worker-limit", () => {
    it("runs at most maxWorkers at once, starts the next in order, and never starts a cancelled one", async () => {
      const { isolate, workers } = standIn(scriptedWorker, { maxWorkers: 1 });
      const first = run(isolate, "block", { limits: { cpuMs: 50 } });
      const cancel = new AbortController();
      const cancelled = run(isolate, "block", { signal: cancel.signal });
      const second = run(isolate, "block", { limits: { cpuMs: 50 } });
      cancel.abort();
      expect(await cancelled).toMatchObject({ ok: false, reason: "toolscript.cancelled" });
      expect(workers).toHaveLength(1);
      expect(await first).toMatchObject({ ok: false, reason: "limit.cpu" });
      expect(await second).toMatchObject({ ok: false, reason: "limit.cpu" });
      expect(workers).toHaveLength(2);
    });

    it("refuses a worker limit below 1", () => {
      expect(() => createWebWorkerToolScriptIsolate({ workerUrl: entry, maxWorkers: 0 })).toThrow(
        RangeError,
      );
    });
  });
});

describe("StandInWorker", () => {
  it("drops what it sends after the parent terminated it", () => {
    const worker = new StandInWorker(() => undefined);
    const heard: unknown[] = [];
    worker.addEventListener("message", (event) => heard.push((event as MessageEvent).data));
    worker.terminate();
    worker.send({ type: "started" });
    expect(heard).toEqual([]);
  });
});
