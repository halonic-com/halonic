import { toolScriptDefaultLimits } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { startedMessage, type WorkerRequest } from "./worker-messages.ts";
import { runInQuickJs, serveRequest, warmUpEngine } from "./worker-serve.ts";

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

    it("never says started when the warm-up fails", async () => {
      const posted: unknown[] = [];
      const failed = Promise.reject(new Error("The QuickJS engine didn't start: acme."));
      const serving = serveRequest(
        { postMessage: (message) => posted.push(message) },
        failed,
        request("acme"),
        runInQuickJs,
      );
      await expect(serving).rejects.toThrow("didn't start");
      expect(posted).toEqual([]);
    });

    it("warms the engine and runs the request's script in QuickJS", async () => {
      await warmUpEngine();
      const result = await runInQuickJs(
        request("export async function run(ctx) { return ctx.input.n + 1; }"),
      );
      expect(result).toMatchObject({ ok: true, output: 42 });
    });
  });
});
