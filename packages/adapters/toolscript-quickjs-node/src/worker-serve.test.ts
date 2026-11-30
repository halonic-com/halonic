import { toolScriptDefaultLimits } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it, vi } from "vitest";
import { startedMessage, type WorkerRequest } from "./worker-messages.ts";
import { runRequestInQuickJs, serveRequest, warmUpEngine } from "./worker-serve.ts";

const limits = toolScriptDefaultLimits.agent;

function request(code: string): WorkerRequest {
  return { runId: "fence-acme", code, input: JSON.stringify({ n: 41 }), limits };
}

/** A promise the test resolves later with `open`. */
function gate() {
  let open = (): void => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}

describe("the worker's side of a run", () => {
  verifies("toolscript-quickjs-node.worker-isolate", () => {
    it("says started only once the engine is warm, so the compile isn't counted as CPU (HAL-22066)", async () => {
      const posted: unknown[] = [];
      const warm = gate();
      const run = gate();
      const serving = serveRequest(
        { postMessage: (message) => posted.push(message) },
        warm.opened,
        request("acme"),
        async () => {
          await run.opened;
          return { ok: true, output: 42, log: [], limits };
        },
      );
      await Promise.resolve();
      expect(posted).toEqual([]);
      warm.open();
      await warm.opened;
      await Promise.resolve();
      expect(posted).toEqual([startedMessage]);
      run.open();
      await serving;
      expect(posted).toEqual([
        startedMessage,
        { result: JSON.stringify({ ok: true, output: 42, log: [], limits }) },
      ]);
    });

    it("starts the request's script only after started is posted, so the CPU kill covers all of it", async () => {
      const posted: unknown[] = [];
      let postedWhenRunStarted: unknown[] | undefined;
      await serveRequest(
        { postMessage: (message) => posted.push(message) },
        Promise.resolve(),
        request("acme"),
        async () => {
          postedWhenRunStarted = [...posted];
          return { ok: true, output: 42, log: [], limits };
        },
      );
      expect(postedWhenRunStarted).toEqual([startedMessage]);
    });

    it("never says started when the warm-up fails", async () => {
      const posted: unknown[] = [];
      const failed = Promise.reject(new Error("The QuickJS engine didn't start: acme."));
      const serving = serveRequest(
        { postMessage: (message) => posted.push(message) },
        failed,
        request("acme"),
        runRequestInQuickJs,
      );
      await expect(serving).rejects.toThrow("didn't start");
      expect(posted).toEqual([]);
    });

    it("warms the engine and runs the request's script in QuickJS", async () => {
      await warmUpEngine();
      // The fix rests on engine.ts keeping the compiled module per thread: a
      // second compile here would put the compile back inside the CPU window.
      const compile = vi.spyOn(WebAssembly, "compile");
      try {
        const result = await runRequestInQuickJs(
          request("export async function run(ctx) { return ctx.input.n + 1; }"),
        );
        expect(result).toMatchObject({ ok: true, output: 42 });
        expect(compile).not.toHaveBeenCalled();
      } finally {
        compile.mockRestore();
      }
    });
  });
});
