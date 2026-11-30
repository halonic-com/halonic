import type { SpawnOptions } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { fileURLToPath } from "node:url";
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
import { createNodeWorkerToolScriptIsolate, workerKillGraceMs } from "./index.ts";
import { workerIsolate } from "./worker-isolate.ts";
import { startWorker, workerStartLimitMs } from "./worker-process.ts";
import { workerRssLimitBytes } from "./worker-watch.ts";

const agent = toolScriptDefaultLimits.agent;

/**
 * An isolate whose workers run the stand-in, counting each start. The
 * stand-in does what the script's code says, such as `block`.
 */
function standIn(
  options: { maxWorkers?: number; startLimitMs?: number; neverReady?: boolean } = {},
) {
  const starts: { args: string[]; options: SpawnOptions }[] = [];
  const isolate = workerIsolate(options, {
    entry: new URL("./test/stand-in-worker.spec.ts", import.meta.url),
    startWorker: (command, args, spawnOptions) => {
      starts.push({ args, options: spawnOptions });
      return startWorker(
        command,
        options.neverReady ? [...args, "never-ready"] : args,
        spawnOptions,
      );
    },
    startLimitMs: options.startLimitMs ?? workerStartLimitMs,
  });
  return { isolate, starts };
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

describe("createNodeWorkerToolScriptIsolate", () => {
  verifies("toolscript-quickjs-node.worker-isolate", () => {
    it("runs a script in a worker with the agent limits and gives its output", async () => {
      const isolate = createNodeWorkerToolScriptIsolate();
      expect(isolate.limits).toEqual(agent);
      const result = await run(isolate, "export function run(ctx) { return ctx.input.n + 1; }", {
        input: { n: 41 },
      });
      expect(result).toEqual({ ok: true, output: 42, log: [], limits: agent });
    });

    it("refuses host functions and secret handles before any worker starts", async () => {
      const { isolate, starts } = standIn();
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
      const withHandle = await run(isolate, "surroundings", {
        input: { token: toolScriptSecretHandle("acme") },
      });
      expect(withHandle).toMatchObject({ ok: false, reason: "toolscript.bad-input" });
      expect(starts).toEqual([]);
    });

    it("starts the worker process with three env keys, plain pipes, no shell and its heap capped", async () => {
      process.env["HALONIC_TEST_SECRET"] = "acme-canary";
      try {
        const { isolate, starts } = standIn();
        const result = await run(isolate, "surroundings");
        expect(result).toMatchObject({
          ok: true,
          output: {
            env: ["LANG", "PATH", "TZ"],
            execArgv: [
              "--max-old-space-size=64",
              "--disallow-code-generation-from-strings",
              "--no-addons",
            ],
            argv: [],
          },
        });
        expect(JSON.stringify(result)).not.toContain("acme-canary");
        // The run's worker, then the spare started for the next run.
        expect(starts).toHaveLength(2);
        expect(starts[0]?.options).toMatchObject({
          env: { PATH: "/nonexistent", TZ: "UTC", LANG: "C.UTF-8" },
          stdio: ["pipe", "pipe", "pipe"],
          shell: false,
          detached: false,
        });
        expect(starts[0]?.args.join(" ")).not.toMatch(/--allow-|--inspect/u);
      } finally {
        delete process.env["HALONIC_TEST_SECRET"];
      }
    });

    it("gives each run a worker of its own, the spare started ahead, never a used one", async () => {
      const { isolate, starts } = standIn();
      const pids = [];
      for (let index = 0; index < 3; index += 1) {
        expect(await run(isolate, "surroundings")).toMatchObject({ ok: true });
        pids.push(starts.length);
      }
      // Each run takes the spare the run before started, and starts the next.
      expect(pids).toEqual([2, 3, 4]);
    });

    it("kills a worker that never reaches the interrupt check at its CPU limit plus the grace", async () => {
      const { isolate } = standIn();
      const cpuMs = 200;
      const startedAt = performance.now();
      const result = await run(isolate, "block", { limits: { cpuMs } });
      const tookMs = performance.now() - startedAt;
      expect(result).toEqual({
        ok: false,
        reason: "limit.cpu",
        log: [],
        limits: { ...agent, cpuMs },
      });
      expect(tookMs).toBeGreaterThanOrEqual(cpuMs + workerKillGraceMs);
    });

    it("kills a worker at its wall clock", async () => {
      const { isolate } = standIn();
      const result = await run(isolate, "block", { limits: { cpuMs: 1_000, wallClockMs: 100 } });
      expect(result).toMatchObject({ ok: false, reason: "limit.wall-clock" });
    });

    it("terminates a running worker with toolscript.cancelled when its signal aborts", async () => {
      const cancel = new AbortController();
      let abortedAt = Number.NaN;
      const isolate = workerIsolate(
        {},
        {
          entry: new URL("./test/stand-in-worker.spec.ts", import.meta.url),
          // Aborts once the worker has said it started, so the run is under way.
          // Aborts on the worker's second frame, `started`.
          startWorker: (command, args, options) => {
            const worker = startWorker(command, args, options);
            let frames = 0;
            worker.stdout?.on("data", () => {
              frames += 1;
              if (frames !== 2) return;
              abortedAt = performance.now();
              cancel.abort();
            });
            return worker;
          },
          startLimitMs: workerStartLimitMs,
        },
      );
      const result = await run(isolate, "block", { signal: cancel.signal });
      expect(result).toMatchObject({ ok: false, reason: "toolscript.cancelled" });
      // Counted from the abort, so a slow worker start on a busy runner doesn't count.
      expect(performance.now() - abortedAt).toBeLessThan(agent.cpuMs);
    });

    it("answers toolscript.failed for a worker that crashes, exits, or never starts, without its error", async () => {
      for (const behaviour of ["crash", "exit"]) {
        const result = await run(standIn().isolate, behaviour);
        expect(result, behaviour).toMatchObject({ ok: false, reason: "toolscript.failed" });
        expect(JSON.stringify(result), behaviour).not.toContain("acme-internal");
      }
      for (const options of [{ neverReady: true }, {}]) {
        const never = standIn({ startLimitMs: 100, ...options }).isolate;
        expect(await run(never, "never-start")).toMatchObject({
          ok: false,
          reason: "toolscript.failed",
        });
      }
    });
  });

  verifies("toolscript-quickjs-node.parent-checks", () => {
    it("answers toolscript.failed for a result that isn't the right shape or protocol", async () => {
      for (const behaviour of ["malformed"]) {
        const result = await run(standIn().isolate, behaviour);
        expect(result, behaviour).toEqual({
          ok: false,
          reason: "toolscript.failed",
          log: [],
          limits: agent,
        });
      }
    });

    it("measures the output itself and refuses one over outputBytes, whatever the worker says", async () => {
      const result = await run(standIn().isolate, "oversized");
      expect(result).toEqual({ ok: false, reason: "limit.output", log: [], limits: agent });
    });

    it("kills a worker that breaks the protocol, and keeps no more than a frame of it", async () => {
      for (const behaviour of ["unknown", "names-a-run", "oversize-header", "not-json", "flood"]) {
        const result = await run(standIn().isolate, behaviour);
        expect(result, behaviour).toEqual({
          ok: false,
          reason: "toolscript.failed",
          message: "The run's worker broke the protocol.",
          log: [],
          limits: agent,
        });
      }
    });

    it("drops what a worker writes to stderr", async () => {
      const result = await run(standIn().isolate, "stderr-flood");
      expect(result).toEqual({ ok: true, output: "acme", log: [], limits: agent });
    });

    it("refuses a message longer than the cut", async () => {
      const result = await run(standIn().isolate, "long-message");
      expect(result).toMatchObject({ ok: false, reason: "toolscript.failed" });
    });

    it("passes the isolate's own cut of a long error message on", async () => {
      const isolate = createNodeWorkerToolScriptIsolate();
      const result = await run(
        isolate,
        'export function run() { throw new Error("x".repeat(1000)); }',
      );
      expect(!result.ok && result.message).toHaveLength(toolScriptMessageCharacters);
    });
  });

  verifies("toolscript-quickjs-node.worker-limit", () => {
    it("runs at most maxWorkers at once, starts the next in order, and never starts a cancelled one", async () => {
      const { isolate, starts } = standIn({ maxWorkers: 1 });
      const first = run(isolate, "block", { limits: { cpuMs: 100 } });
      const cancel = new AbortController();
      const cancelled = run(isolate, "block", { signal: cancel.signal });
      const second = run(isolate, "block", { limits: { cpuMs: 100 } });
      cancel.abort();
      expect(await cancelled).toMatchObject({ ok: false, reason: "toolscript.cancelled" });
      // The first run's worker and the spare.
      expect(starts).toHaveLength(2);
      // The second run's CPU limit starts with its own worker, so the first's wait doesn't count.
      expect(await first).toMatchObject({ ok: false, reason: "limit.cpu" });
      expect(await second).toMatchObject({ ok: false, reason: "limit.cpu" });
      expect(starts).toHaveLength(3);
    });

    it.runIf(process.platform === "linux" || process.platform === "darwin")(
      "kills a worker over its memory or open files with limit.memory, and the parent goes on",
      { timeout: 20_000 },
      async () => {
        expect(workerRssLimitBytes).toBe(256 * 1024 * 1024);
        for (const behaviour of ["rss-bomb", "fd-bomb"]) {
          const result = await run(standIn().isolate, behaviour, {
            limits: { cpuMs: 10_000, wallClockMs: 15_000 },
          });
          expect(result, behaviour).toMatchObject({ ok: false, reason: "limit.memory" });
        }
      },
    );

    it("refuses a script too large for one frame before it takes a slot or a worker", async () => {
      const { isolate, starts } = standIn({ maxWorkers: 1 });
      const result = await run(isolate, "x".repeat(1024 * 1024));
      expect(result).toEqual({
        ok: false,
        reason: "toolscript.failed",
        message: "The script is too large to run.",
        log: [],
        limits: agent,
      });
      expect(starts).toEqual([]);
      // The slot was never taken, so the next run still gets one.
      expect(await run(isolate, "surroundings")).toMatchObject({ ok: true });
    });

    it.runIf(process.platform === "linux")(
      "gives the worker no fd the parent opened, only its three pipes and Node's own",
      async () => {
        const canary = openSync(fileURLToPath(import.meta.url), "r");
        try {
          const result = await run(standIn().isolate, "fds");
          expect(result).toMatchObject({ ok: true });
          const fds = (result.ok ? result.output : []) as { fd: number; target: string }[];
          expect(fds.map((entry) => entry.target)).not.toContain(fileURLToPath(import.meta.url));
          expect(
            fds.filter((entry) => entry.target.startsWith("/")).map((entry) => entry.target),
          ).toEqual(expect.not.arrayContaining([expect.stringMatching(/\.(ts|js)$/u)]));
          expect(fds.slice(0, 3).map((entry) => entry.target)).toEqual([
            expect.stringMatching(/^(pipe|socket):/u),
            expect.stringMatching(/^(pipe|socket):/u),
            expect.stringMatching(/^(pipe|socket):/u),
          ]);
        } finally {
          closeSync(canary);
        }
      },
    );

    it("refuses a worker limit below 1", () => {
      expect(() => createNodeWorkerToolScriptIsolate({ maxWorkers: 0 })).toThrow(RangeError);
    });
  });
});
