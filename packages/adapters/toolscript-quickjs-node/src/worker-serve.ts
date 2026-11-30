// The worker process's two steps, apart from its stdio so a test can drive
// them (HAL-22110): warm the QuickJS engine before `ready`, and say `started`
// before anything from the request runs.

import { createQuickJsToolScriptIsolate } from "@halonicjs/adapter-toolscript-quickjs";
import type { ToolScriptIsolateResult } from "@halonicjs/ports";
import { startedMessage, type WorkerRequest, type WorkerResultMessage } from "./worker-messages.ts";

/** Where the worker's messages to the parent go: one frame each on stdout. */
export type WriteMessage = (message: typeof startedMessage | WorkerResultMessage) => void;

/**
 * Compiles the QuickJS engine with an empty run. The worker awaits this before
 * it says `ready`: the parent's CPU limit starts at `started`, and a compile
 * inside it can end a run on `limit.cpu` on a busy machine (HAL-22066), so the
 * start limit covers the compile instead. The run after it reuses the
 * compiled engine (`compiled ??=` in the QuickJS adapter's `engine.ts`).
 */
export async function warmUpEngine(): Promise<void> {
  const warmUp = createQuickJsToolScriptIsolate();
  const result = await warmUp.run({
    runId: "warm-up",
    code: "export function run() { return null; }",
    input: null,
    functions: {},
    limits: warmUp.limits,
  });
  // A worker that can't run an empty script must never say `ready`.
  if (!result.ok) throw new Error(`the QuickJS warm-up failed: ${result.reason}`);
}

/** Runs the request's script in QuickJS, with no functions on `ctx`. */
export async function runRequestInQuickJs(
  request: WorkerRequest,
): Promise<ToolScriptIsolateResult> {
  return await createQuickJsToolScriptIsolate({ limits: request.limits }).run({
    runId: request.runId,
    code: request.code,
    input: JSON.parse(request.input),
    functions: {},
    limits: request.limits,
  });
}

/**
 * Serves the one request: says `started`, runs it with `run`, then writes the
 * result. Nothing from the request may run before `started`: the parent's CPU
 * kill counts from there, and before it only the start limit is over the worker.
 */
export async function serveRequest(
  write: WriteMessage,
  request: WorkerRequest,
  run: (request: WorkerRequest) => Promise<ToolScriptIsolateResult>,
): Promise<void> {
  write(startedMessage);
  const { limits: _parentKeepsItsOwn, ...result } = await run(request);
  write({ type: "result", result: JSON.stringify(result) });
}
