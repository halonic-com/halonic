// The code a run's worker process starts with (ADR 2.2, HAL-19678). It gets
// nothing but one `run` frame on stdin: no env beyond the three keys the
// parent sets, no argv and no host functions. It runs the script in the
// QuickJS isolate with no functions on `ctx`, sends the result back as one
// frame on stdout and exits. It never serves a second run.

import { stdin, stdout } from "node:process";
import { createQuickJsToolScriptIsolate } from "@halonicjs/adapter-toolscript-quickjs";
import { parse } from "@halonicjs/schema-kit";
import { encodeFrame, FrameReader } from "./worker-frames.ts";
import {
  readyMessage,
  startedMessage,
  type WorkerRequest,
  type WorkerResultMessage,
  workerRequest,
} from "./worker-messages.ts";

const reader = new FrameReader();
let taken = false;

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
  void run(request.value as unknown as WorkerRequest);
});
// The parent is gone: nothing can take a result any more.
stdin.once("end", () => process.exit(0));
// Compile the QuickJS engine before saying `ready`: the parent's CPU limit
// starts at `started`, and a compile inside it can end a run on `limit.cpu`
// on a busy machine (HAL-22066). The start limit covers this warm-up instead.
const warmUp = createQuickJsToolScriptIsolate();
await warmUp.run({
  runId: "warm-up",
  code: "export function run() { return null; }",
  input: null,
  functions: {},
  limits: warmUp.limits,
});
stdout.write(encodeFrame(readyMessage));

async function run(request: WorkerRequest): Promise<void> {
  stdout.write(encodeFrame(startedMessage));
  const { limits: _parentKeepsItsOwn, ...result } = await createQuickJsToolScriptIsolate({
    limits: request.limits,
  }).run({
    runId: request.runId,
    code: request.code,
    input: JSON.parse(request.input),
    functions: {},
    limits: request.limits,
  });
  const message: WorkerResultMessage = { type: "result", result: JSON.stringify(result) };
  stdout.write(encodeFrame(message), () => process.exit(0));
}
