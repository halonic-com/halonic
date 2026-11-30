// The worker's side of one run, apart from `worker-entry.ts` so a test can
// drive it without a worker thread.

import { createQuickJsToolScriptIsolate } from "@halonicjs/adapter-toolscript-quickjs";
import { type ToolScriptIsolateResult, toolScriptDefaultLimits } from "@halonicjs/ports";
import { startedMessage, type WorkerRequest, type WorkerResultMessage } from "./worker-messages.ts";

/** The part of the worker's message port a run uses. */
export interface WorkerReplyPort {
  postMessage(message: unknown): void;
}

/** Runs one request in the isolate and answers with its result. */
export type RunWorkerRequest = (request: WorkerRequest) => Promise<ToolScriptIsolateResult>;

/**
 * Compiles the QuickJS engine in this thread by running an empty script. The
 * compile is cached per thread and, on a busy machine, can take longer than
 * a run's whole CPU limit, so it must be done before the parent's timers start.
 */
export async function warmUpEngine(): Promise<void> {
  const result = await createQuickJsToolScriptIsolate().run({
    runId: "warm-up",
    code: "export async function run() { return null; }",
    input: null,
    functions: {},
    limits: toolScriptDefaultLimits.agent,
  });
  if (!result.ok) throw new Error(`The QuickJS engine didn't start: ${result.reason}.`);
}

/** Runs `request` in a QuickJS isolate of its own, with no functions on `ctx`. */
export const runRequestInQuickJs: RunWorkerRequest = (request) =>
  createQuickJsToolScriptIsolate({ limits: request.limits }).run({
    runId: request.runId,
    code: request.code,
    input: JSON.parse(request.input),
    functions: {},
    limits: request.limits,
  });

/**
 * Says `started` only once `ready` (the engine warm-up) has settled, so the
 * parent's CPU and wall-clock timers count the script and not the compile
 * (HAL-22066), then sends the result as JSON text. A failed warm-up rejects,
 * which crashes the worker: the parent answers `toolscript.failed`.
 *
 * `started` covers the engine compiled by the fixed, empty warm-up script and
 * nothing else. Nothing from the request (its code or its input) may run
 * before `started` is posted: until then only the parent's start limit
 * applies, not its CPU kill, so `run` is called only after the post.
 */
export async function serveRequest(
  port: WorkerReplyPort,
  ready: Promise<void>,
  request: WorkerRequest,
  run: RunWorkerRequest,
): Promise<void> {
  await ready;
  port.postMessage(startedMessage);
  const result = await run(request);
  const message: WorkerResultMessage = { result: JSON.stringify(result) };
  port.postMessage(message);
}
