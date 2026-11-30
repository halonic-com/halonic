import { startedMessage, type WorkerRequest } from "@halonicjs/adapter-toolscript-quickjs";
import { toolScriptDefaultLimits } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it, vi } from "vitest";
import { runRequestInQuickJs, serveRequest, warmUpEngine } from "./worker-serve.ts";

const limits = toolScriptDefaultLimits.agent;

function request(code: string): WorkerRequest {
  return { type: "run", runId: "acme-run", code, input: '{"n":41}', limits };
}

describe("the worker's side of a run", () => {
  verifies("toolscript-quickjs-node.worker-isolate", () => {
    it("says started before anything from the request runs, so the CPU kill covers all of it (HAL-22110)", async () => {
      const written: unknown[] = [];
      // What had been written each time the request's run was called: the run
      // must come after `started`, or the script runs before the parent's CPU kill.
      const writtenWhenRun: unknown[][] = [];
      let finishRun = () => {};
      const serving = serveRequest(
        (message) => written.push(message),
        request("acme"),
        async () => {
          writtenWhenRun.push([...written]);
          await new Promise<void>((resolve) => {
            finishRun = resolve;
          });
          return { ok: true, output: 42, log: [], limits };
        },
      );
      expect(writtenWhenRun).toEqual([[startedMessage]]);
      finishRun();
      await serving;
      expect(written).toEqual([
        startedMessage,
        { type: "result", result: JSON.stringify({ ok: true, output: 42, log: [] }) },
      ]);
    });

    it("runs the request's script on the warmed engine without compiling it again", async () => {
      await warmUpEngine();
      // The warm-up only helps because the compiled engine is cached per process.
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
