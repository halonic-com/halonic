// The code a run's worker starts with (ADR 2.2). It gets nothing but the one
// request over its message port: no env, argv, workerData or host
// functions. It runs the script in the QuickJS isolate with no functions on
// `ctx`, sends the result back as JSON text and is then terminated by the
// parent, which checks that result itself.

import { parentPort } from "node:worker_threads";
import type { WorkerRequest } from "./worker-messages.ts";
import { runRequestInQuickJs, serveRequest, warmUpEngine } from "./worker-serve.ts";

const port = parentPort;
if (port === null) throw new Error("worker-entry.ts runs only as a worker thread.");

// Starts at once, while the parent sends the request; the parent's start
// limit covers it, its CPU limit doesn't.
const ready = warmUpEngine();

port.once("message", (request: WorkerRequest) =>
  serveRequest(port, ready, request, runRequestInQuickJs),
);
