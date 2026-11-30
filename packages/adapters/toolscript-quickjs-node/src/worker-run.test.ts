import type { WorkerRequest } from "@halonicjs/adapter-toolscript-quickjs";
import { toolScriptDefaultLimits } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it, vi } from "vitest";
import type { WorkerHandler, WorkerSpare } from "./worker-process.ts";
import { runInWorker } from "./worker-run.ts";

// The parent's check of a worker's result throws, whatever the result says.
vi.mock("@halonicjs/adapter-toolscript-quickjs", async (original) => ({
  ...(await original<typeof import("@halonicjs/adapter-toolscript-quickjs")>()),
  checkedResult: () => {
    throw new RangeError("Maximum call stack size exceeded");
  },
}));

/** A worker that is ready at once and keeps the handler it is given. */
class StandInWorker {
  readonly ready = Promise.resolve(true);
  readonly pid = undefined;
  handler: WorkerHandler | undefined;
  killed = false;

  assign(_request: WorkerRequest, handler: WorkerHandler): void {
    this.handler = handler;
  }

  kill(): void {
    this.killed = true;
  }
}

const limits = toolScriptDefaultLimits.agent;
const request: WorkerRequest = { type: "run", runId: "acme-run", code: "", input: "null", limits };

verifies("toolscript-quickjs-node.worker-isolate", () => {
  it("fails the run with toolscript.failed and kills the worker when checking its result throws", async () => {
    const worker = new StandInWorker();
    const spare = { take: () => worker } as unknown as WorkerSpare;

    const outcome = runInWorker(spare, 1000, request);
    await vi.waitFor(() => expect(worker.handler).toBeDefined());
    worker.handler?.started();
    worker.handler?.result({ type: "result", result: '{"ok":true,"output":1,"log":[]}' });

    expect(await outcome).toMatchObject({ ok: false, reason: "toolscript.failed" });
    expect(JSON.stringify(await outcome)).not.toContain("call stack");
    expect(worker.killed).toBe(true);
  });
});
