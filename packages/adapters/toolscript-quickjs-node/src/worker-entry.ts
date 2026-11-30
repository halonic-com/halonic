// The code a run's worker process starts with (ADR 2.2, HAL-19678). It gets
// nothing but one `run` frame on stdin: no env beyond the three keys the
// parent sets, no argv and no host functions. It runs the script in the
// QuickJS isolate with no functions on `ctx` (`worker-serve.ts`), sends the
// result back as one frame on stdout and exits. It never serves a second run.

import { stdin, stdout } from "node:process";
import {
  readyMessage,
  type WorkerRequest,
  workerRequest,
} from "@halonicjs/adapter-toolscript-quickjs";
import { parse } from "@halonicjs/schema-kit";
import { encodeFrame, FrameReader } from "./worker-frames.ts";
import {
  runRequestInQuickJs,
  serveRequest,
  type WriteMessage,
  warmUpEngine,
} from "./worker-serve.ts";

const reader = new FrameReader();
let taken = false;

/** Writes one frame; after the result, exits once stdout has taken it. */
const writeMessage: WriteMessage = (message) => {
  if (message.type === "result") stdout.write(encodeFrame(message), () => process.exit(0));
  else stdout.write(encodeFrame(message));
};

stdin.on("data", (chunk: Buffer) => {
  // A broken frame, a second run or anything but `run` ends the process: the parent sees the exit.
  let frames: unknown[];
  try {
    frames = reader.push(chunk);
  } catch {
    process.exit(2);
  }
  if (frames.length === 0) return;
  const request = parse(workerRequest, frames[0]);
  if (taken || frames.length > 1 || !request.ok) process.exit(2);
  taken = true;
  // The shape is checked; the limits come from the parent, which the worker trusts.
  void serveRequest(writeMessage, request.value as unknown as WorkerRequest, runRequestInQuickJs);
});
// The parent is gone: nothing can take a result any more.
stdin.once("end", () => process.exit(0));
// Compile the QuickJS engine before saying `ready`, so the start limit covers
// the compile and the parent's CPU limit, from `started`, only the run (HAL-22066).
await warmUpEngine();
stdout.write(encodeFrame(readyMessage));
