// A stand-in for worker-entry.ts in the tests: a worker process that does
// what the request's `code` says, so the parent's side meets each way a
// worker can go wrong.

import { openSync, readdirSync, readlinkSync } from "node:fs";
import { stdin, stdout } from "node:process";
import {
  readyMessage,
  startedMessage,
  type WorkerRequest,
} from "@halonicjs/adapter-toolscript-quickjs";
import { encodeFrame, FrameReader, maxFrameBytes } from "../worker-frames.ts";

const reader = new FrameReader();
stdin.on("data", (chunk: Buffer) => {
  const [request] = reader.push(chunk) as WorkerRequest[];
  if (request !== undefined) behave(request.code);
});
stdin.once("end", () => process.exit(0));
if (process.argv.at(-1) !== "never-ready") stdout.write(encodeFrame(readyMessage));

function result(value: unknown): void {
  stdout.write(encodeFrame({ type: "result", result: JSON.stringify(value) }));
}

function behave(behaviour: string): void {
  if (behaviour === "never-start") return;
  stdout.write(encodeFrame(startedMessage));
  switch (behaviour) {
    case "block":
      // A native loop that never reaches QuickJS's interrupt check: only the kill ends it.
      for (;;) {}
    case "crash":
      throw new Error("acme stand-in crashed in acme-internal-frame");
    case "exit":
      process.exit(0);
      break;
    case "malformed":
      result({ ok: true, output: "acme", log: "not a list" });
      break;
    case "oversized":
      result({ ok: true, output: "x".repeat(70_000), log: [] });
      break;
    case "long-message":
      result({ ok: false, reason: "toolscript.script-error", message: "x".repeat(301), log: [] });
      break;
    case "names-a-run":
      stdout.write(encodeFrame({ type: "result", result: "{}", runId: "acme-other" }));
      break;
    case "oversize-header": {
      const header = Buffer.alloc(4);
      header.writeUInt32BE(maxFrameBytes + 1);
      stdout.write(header);
      break;
    }
    case "not-json":
      stdout.write(Buffer.concat([Buffer.from([0, 0, 0, 3]), Buffer.from("{{{")]));
      break;
    case "flood":
      for (let index = 0; index < 1_000; index += 1) stdout.write(encodeFrame(startedMessage));
      break;
    case "stderr-flood":
      for (let index = 0; index < 64; index += 1) process.stderr.write("\u001b[31m".repeat(16_384));
      result({ ok: true, output: "acme", log: [] });
      break;
    case "rss-bomb": {
      // Native memory outside the V8 heap, touched so it counts in RSS.
      const kept: Buffer[] = [];
      for (;;) kept.push(Buffer.alloc(16 * 1024 * 1024, 1));
    }
    case "fd-bomb":
      for (;;) openSync(process.execPath, "r");
    case "fds": {
      // Read before anything else opens a file, so only what the worker started with shows.
      const fds = readdirSync("/proc/self/fd")
        .map(Number)
        .sort((a, b) => a - b);
      const open = fds.flatMap((fd) => {
        try {
          return [{ fd, target: readlinkSync(`/proc/self/fd/${fd}`) }];
        } catch {
          return [];
        }
      });
      result({ ok: true, output: open, log: [] });
      break;
    }
    case "surroundings":
      result({
        ok: true,
        output: {
          env: Object.keys(process.env).sort(),
          execArgv: process.execArgv,
          argv: process.argv.slice(2),
        },
        log: [],
      });
      break;
    default:
      stdout.write(encodeFrame("an unknown behaviour"));
  }
}
