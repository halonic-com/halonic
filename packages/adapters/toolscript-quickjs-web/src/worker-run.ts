// One run in one dedicated Web Worker, and the parent's side of its limits
// (ADR 2.2 and 2.3). `postMessage` is the only channel. The parent's timers
// start when the worker says `started`, and the parent terminates the worker
// on every way out, so no worker outlives its run.

import {
  checkedResult,
  failedRun,
  type WorkerRequest,
  workerMessage,
} from "@halonicjs/adapter-toolscript-quickjs";
import type { ToolScriptIsolateResult, ToolScriptLimits } from "@halonicjs/ports";
import { parse } from "@halonicjs/schema-kit";

/**
 * How long past its CPU limit a worker may run before the parent kills it.
 * The isolate's own interrupt check stops a busy script at the limit; this
 * catches a long native operation that never reaches that check (ADR 2.3).
 */
export const workerKillGraceMs = 500;

/** How long a new worker has to say `started` before the parent gives up on it. */
export const workerStartLimitMs = 10_000;

/** The events of a worker the parent listens to. */
export type RunWorkerEvent = "message" | "messageerror" | "error";

/** The parts of a Web `Worker` the parent uses; tests give a stand-in. */
export interface RunWorker {
  postMessage(message: WorkerRequest): void;
  terminate(): void;
  addEventListener(type: RunWorkerEvent, listener: (event: Event) => void): void;
  removeEventListener(type: RunWorkerEvent, listener: (event: Event) => void): void;
}

/** Starts a worker; tests count the starts. */
export type StartWorker = (entry: URL) => RunWorker;

/**
 * The browser's own `new Worker`, as a classic script: `importScripts` is then
 * there for the policy to refuse, rather than missing, as in a module worker.
 */
export const startWorker: StartWorker = (entry) =>
  new Worker(entry, { type: "classic", name: "toolscript-run" });

/** Where and how a run's worker starts. */
export interface WorkerPlace {
  /** The worker's script: `worker-entry.ts` built as a classic script, or a test's stand-in. */
  readonly entry: URL;
  readonly startWorker: StartWorker;
  /** How long a worker has to say `started`; {@link workerStartLimitMs} outside tests. */
  readonly startLimitMs: number;
}

/**
 * Runs `request` in a new worker at `place` and terminates it once the run
 * has a result: the worker's, checked by the parent, or the parent's own
 * when the worker overran its CPU limit plus {@link workerKillGraceMs}
 * (`limit.cpu`) or its wall clock (`limit.wall-clock`), `signal` aborted
 * (`toolscript.cancelled`), or the worker failed, sent a message that
 * couldn't be read or never started (`toolscript.failed`).
 */
export function runInWorker(
  place: WorkerPlace,
  request: WorkerRequest,
  signal?: AbortSignal,
): Promise<ToolScriptIsolateResult> {
  // Cancelled while it waited for its turn: no worker starts.
  if (signal?.aborted) return Promise.resolve(failedRun("toolscript.cancelled", request.limits));
  return new Promise((resolve) => {
    const worker = place.startWorker(place.entry);
    new WorkerRun(worker, request.limits, place.startLimitMs, signal, resolve).start(request);
  });
}

/** The parent's watch over one worker, from its start to its one result. */
class WorkerRun {
  readonly #worker: RunWorker;
  readonly #limits: ToolScriptLimits;
  readonly #signal: AbortSignal | undefined;
  readonly #resolve: (result: ToolScriptIsolateResult) => void;
  readonly #timers: ReturnType<typeof setTimeout>[] = [];
  #started = false;
  #done = false;

  constructor(
    worker: RunWorker,
    limits: ToolScriptLimits,
    startLimitMs: number,
    signal: AbortSignal | undefined,
    resolve: (result: ToolScriptIsolateResult) => void,
  ) {
    this.#worker = worker;
    this.#limits = limits;
    this.#signal = signal;
    this.#resolve = resolve;
    this.#after(startLimitMs, "toolscript.failed");
  }

  start(request: WorkerRequest): void {
    this.#worker.addEventListener("message", this.#heard);
    this.#worker.addEventListener("messageerror", this.#stopped);
    this.#worker.addEventListener("error", this.#stopped);
    this.#signal?.addEventListener("abort", this.#cancelled, { once: true });
    this.#worker.postMessage(request);
  }

  readonly #heard = (event: Event): void => {
    const message = parse(workerMessage, (event as MessageEvent).data);
    // `started`, then one `result`: anything else, `ready` included, breaks the protocol.
    const expected = this.#started ? "result" : "started";
    if (!message.ok || message.value.type !== expected) {
      this.#finish(failedRun("toolscript.failed", this.#limits));
      return;
    }
    if (message.value.type === "result") {
      this.#finish(checkedResult(message.value, this.#limits));
      return;
    }
    this.#started = true;
    this.#clearTimers();
    this.#after(this.#limits.cpuMs + workerKillGraceMs, "limit.cpu");
    if (this.#limits.wallClockMs !== null)
      this.#after(this.#limits.wallClockMs, "limit.wall-clock");
  };

  /** An error or an unreadable message; never the error's text, which may hold a stack (S13). */
  readonly #stopped = (): void => {
    this.#finish(
      failedRun("toolscript.failed", this.#limits, "The run's worker stopped without a result."),
    );
  };

  readonly #cancelled = (): void => {
    this.#finish(failedRun("toolscript.cancelled", this.#limits));
  };

  #after(ms: number, reason: "toolscript.failed" | "limit.cpu" | "limit.wall-clock"): void {
    this.#timers.push(setTimeout(() => this.#finish(failedRun(reason, this.#limits)), ms));
  }

  #finish(result: ToolScriptIsolateResult): void {
    if (this.#done) return;
    this.#done = true;
    this.#clearTimers();
    this.#signal?.removeEventListener("abort", this.#cancelled);
    this.#worker.removeEventListener("message", this.#heard);
    this.#worker.removeEventListener("messageerror", this.#stopped);
    this.#worker.removeEventListener("error", this.#stopped);
    // The result is final now; terminate() ends the worker whatever it is doing.
    this.#worker.terminate();
    this.#resolve(result);
  }

  #clearTimers(): void {
    for (const timer of this.#timers.splice(0)) clearTimeout(timer);
  }
}
