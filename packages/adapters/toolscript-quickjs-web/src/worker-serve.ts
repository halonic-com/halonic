// What a run's Web Worker does with the one request it gets (ADR 2.2), kept
// apart from worker-entry.ts so the tests run it without a browser. It runs
// the script in the QuickJS isolate with no functions on `ctx` and sends the
// result back as JSON text; the parent checks that result itself.

import {
  createQuickJsToolScriptIsolate,
  startedMessage,
  type WorkerRequest,
  type WorkerResultMessage,
} from "@halonicjs/adapter-toolscript-quickjs";

/** Sends one message to the parent. */
export type SendToParent = (message: typeof startedMessage | WorkerResultMessage) => void;

/** Says `started`, runs `request` in a fresh QuickJS isolate, then sends its result. */
export async function serveRequest(request: WorkerRequest, send: SendToParent): Promise<void> {
  send(startedMessage);
  // The result shape is strict, and the parent reports its own limits, never the worker's.
  const { limits: _parentKeepsItsOwn, ...result } = await createQuickJsToolScriptIsolate({
    limits: request.limits,
  }).run({
    runId: request.runId,
    code: request.code,
    input: JSON.parse(request.input),
    functions: {},
    limits: request.limits,
  });
  send({ type: "result", result: JSON.stringify(result) });
}
