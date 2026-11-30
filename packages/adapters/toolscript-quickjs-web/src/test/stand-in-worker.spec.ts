// Stand-ins for a run's Web Worker in the tests, which run under Node with
// no browser. `inProcessWorker` serves the request with worker-serve.ts, as
// the real worker does; `scriptedWorker` does what the request's `code`
// says, so the parent's side meets each way a worker can go wrong. Both
// deliver their messages as events on a later turn, as a browser does.

import type { WorkerRequest } from "@halonicjs/adapter-toolscript-quickjs";
import type { RunWorker, StartWorker } from "../worker-run.ts";
import { serveRequest } from "../worker-serve.ts";

/** A stand-in worker; `terminated` says whether the parent ended it. */
export class StandInWorker extends EventTarget implements RunWorker {
  terminated = false;
  readonly #answer: (worker: StandInWorker, request: WorkerRequest) => void;

  constructor(answer: (worker: StandInWorker, request: WorkerRequest) => void) {
    super();
    this.#answer = answer;
  }

  postMessage(request: WorkerRequest): void {
    setTimeout(() => this.#answer(this, structuredClone(request)), 0);
  }

  terminate(): void {
    this.terminated = true;
  }

  /** Sends `message` to the parent, unless the parent has ended this worker. */
  send(message: unknown): void {
    if (!this.terminated) this.dispatchEvent(new MessageEvent("message", { data: message }));
  }

  /** Raises the worker's `error` event, as an uncaught error in it does. */
  fail(event: string): void {
    if (!this.terminated) this.dispatchEvent(new ErrorEvent(event, { message: "acme-internal" }));
  }
}

/** A worker that runs the script in QuickJS, in this thread. */
export const inProcessWorker: StartWorker = () =>
  new StandInWorker((worker, request) => {
    serveRequest(request, (message) => worker.send(message)).catch(() => worker.fail("error"));
  });

/** A worker that does what the request's `code` names, such as `block`. */
export const scriptedWorker: StartWorker = () =>
  new StandInWorker((worker, { code: behaviour }) => {
    if (behaviour === "never-start") return;
    if (behaviour === "unknown") {
      worker.send("an unknown message");
      return;
    }
    worker.send({ type: "started" });
    answerAfterStart(worker, behaviour);
  });

function answerAfterStart(worker: StandInWorker, behaviour: string): void {
  switch (behaviour) {
    case "block":
      // A worker stuck where QuickJS's interrupt check never runs: only terminate() ends it.
      return;
    case "error":
    case "messageerror":
      worker.fail(behaviour);
      return;
    case "malformed":
      worker.send({
        type: "result",
        result: JSON.stringify({ ok: true, output: "acme", log: "not a list" }),
      });
      return;
    case "oversized":
      worker.send({
        type: "result",
        result: JSON.stringify({ ok: true, output: "x".repeat(70_000), log: [] }),
      });
      return;
    default:
      worker.send({
        type: "result",
        result: JSON.stringify({
          ok: false,
          reason: "toolscript.script-error",
          message: "x".repeat(301),
          log: [],
        }),
      });
  }
}
