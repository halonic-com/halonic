// One run in one worker process, and the parent's side of its limits
// (ADR 2.2 and 2.3, HAL-19678). The parent's CPU and wall-clock timers
// start when the worker says `started`, its watch over memory and open
// files when the run is sent, and the parent kills the worker on every way
// out, so no worker outlives its run.

import {
  checkedResult,
  failedRun,
  type WorkerRequest,
  type WorkerResultMessage,
} from "@halonicjs/adapter-toolscript-quickjs";
import type { ToolScriptIsolateResult, ToolScriptLimits } from "@halonicjs/ports";
import type { WorkerHandler, WorkerProcess, WorkerSpare } from "./worker-process.ts";
import { usageReader, watchIntervalMs, watchUsage } from "./worker-watch.ts";

/**
 * How long past its CPU limit a worker may run before the parent kills it.
 * The isolate's own interrupt check stops a busy script at the limit; this
 * catches a long native operation that never reaches that check (ADR 2.3).
 */
export const workerKillGraceMs = 500;

/**
 * Runs `request` in the next worker of `spare` and kills it once the run
 * has a result: the worker's, checked by the parent, or the parent's own
 * when the worker overran its CPU limit plus {@link workerKillGraceMs}
 * (`limit.cpu`), its wall clock (`limit.wall-clock`) or its memory or open
 * files (`limit.memory`), `signal` aborted (`toolscript.cancelled`), or the
 * worker crashed, exited, never started or broke the protocol
 * (`toolscript.failed`).
 */
export function runInWorker(
  spare: WorkerSpare,
  startLimitMs: number,
  request: WorkerRequest,
  signal?: AbortSignal,
): Promise<ToolScriptIsolateResult> {
  // Cancelled while it waited for its turn: no worker is taken.
  if (signal?.aborted) return Promise.resolve(failedRun("toolscript.cancelled", request.limits));
  return new Promise((resolve) => {
    new WorkerRun(spare.take(), request.limits, signal, resolve).start(request, startLimitMs);
  });
}

/** The parent's watch over one worker, from its start to its one result. */
class WorkerRun implements WorkerHandler {
  readonly #worker: WorkerProcess;
  readonly #limits: ToolScriptLimits;
  readonly #signal: AbortSignal | undefined;
  readonly #resolve: (result: ToolScriptIsolateResult) => void;
  readonly #timers: ReturnType<typeof setTimeout>[] = [];
  #stopWatch: () => void = () => undefined;
  #done = false;

  constructor(
    worker: WorkerProcess,
    limits: ToolScriptLimits,
    signal: AbortSignal | undefined,
    resolve: (result: ToolScriptIsolateResult) => void,
  ) {
    this.#worker = worker;
    this.#limits = limits;
    this.#signal = signal;
    this.#resolve = resolve;
  }

  start(request: WorkerRequest, startLimitMs: number): void {
    this.#signal?.addEventListener("abort", this.#cancelled, { once: true });
    void this.#worker.ready
      .then((ready) => {
        if (this.#done) return;
        if (!ready) {
          this.gone();
          return;
        }
        this.#after(startLimitMs, "toolscript.failed");
        this.#watch();
        this.#worker.assign(request, this);
      })
      // Never an unhandled rejection in the server: whatever throws here ends this run only.
      .catch(() => this.gone());
  }

  started(): void {
    this.#clearTimers();
    this.#after(this.#limits.cpuMs + workerKillGraceMs, "limit.cpu");
    if (this.#limits.wallClockMs !== null)
      this.#after(this.#limits.wallClockMs, "limit.wall-clock");
  }

  result(message: WorkerResultMessage): void {
    let result: ToolScriptIsolateResult;
    try {
      result = checkedResult(message, this.#limits);
    } catch {
      // Called from the worker's pipe: a throw here would reach the server's
      // event loop and leave the run without a result (HAL-19681).
      result = failedRun(
        "toolscript.failed",
        this.#limits,
        "The run's result couldn't be checked.",
      );
    }
    this.#finish(result);
  }

  broken(): void {
    this.#finish(
      failedRun("toolscript.failed", this.#limits, "The run's worker broke the protocol."),
    );
  }

  /** A crash or an exit without a result; never the worker's own text, which may hold a stack (S13). */
  gone(): void {
    this.#finish(
      failedRun("toolscript.failed", this.#limits, "The run's worker stopped without a result."),
    );
  }

  readonly #cancelled = (): void => {
    this.#finish(failedRun("toolscript.cancelled", this.#limits));
  };

  #watch(): void {
    const pid = this.#worker.pid;
    const read = pid === undefined ? undefined : usageReader(pid);
    if (read === undefined) return;
    this.#stopWatch = watchUsage(
      read,
      () => this.#finish(failedRun("limit.memory", this.#limits)),
      watchIntervalMs(),
    );
  }

  #after(ms: number, reason: "toolscript.failed" | "limit.cpu" | "limit.wall-clock"): void {
    this.#timers.push(setTimeout(() => this.#finish(failedRun(reason, this.#limits)), ms));
  }

  #finish(result: ToolScriptIsolateResult): void {
    if (this.#done) return;
    this.#done = true;
    this.#clearTimers();
    this.#stopWatch();
    this.#signal?.removeEventListener("abort", this.#cancelled);
    // The result is final now; the kill ends the process whatever it is doing.
    this.#worker.kill();
    this.#resolve(result);
  }

  #clearTimers(): void {
    for (const timer of this.#timers.splice(0)) clearTimeout(timer);
  }
}
