// The script a run's dedicated Web Worker starts with (ADR 2.2), built as a
// classic script and served with `toolScriptWorkerCsp`. It gets nothing but
// the one request through `postMessage`, the only channel to the parent.
// An error is reported to the parent's `error` event, which ends the run.

import type { WorkerRequest } from "@halonicjs/adapter-toolscript-quickjs";
import { serveRequest } from "./worker-serve.ts";

/** The parts of a dedicated worker's global scope this script uses. */
interface DedicatedWorkerScope {
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<WorkerRequest>) => void,
    options: { once: true },
  ): void;
  postMessage(message: unknown): void;
}

const scope = globalThis as unknown as DedicatedWorkerScope;

scope.addEventListener(
  "message",
  (event) => {
    serveRequest(event.data, (message) => scope.postMessage(message)).catch(reportError);
  },
  { once: true },
);
