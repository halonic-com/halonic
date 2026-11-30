import { failedRun, refusalOf, WorkerSlots } from "@halonicjs/adapter-toolscript-quickjs";
import {
  effectiveToolScriptLimits,
  type ToolScriptIsolate,
  type ToolScriptLimits,
  toolScriptDefaultLimits,
} from "@halonicjs/ports";
import { runInWorker, startWorker, type WorkerPlace, workerStartLimitMs } from "./worker-run.ts";

/** The most workers at once by default: 4, or fewer on a computer with fewer cores. */
export function defaultWorkerLimit(): number {
  return Math.max(1, Math.min(4, navigator.hardwareConcurrency || 1));
}

/** Options for {@link createWebWorkerToolScriptIsolate}. */
export interface WebWorkerToolScriptIsolateOptions {
  /**
   * Where the app serves `worker-entry.ts`, built as a classic script, from
   * its own origin and with `toolScriptWorkerCsp` on the response.
   */
  readonly workerUrl: URL;
  /** The most a run gets; the agent defaults of ADR 2.3 when left out. */
  readonly limits?: ToolScriptLimits;
  /** The most runs in a worker at once, the rest waiting in order; {@link defaultWorkerLimit} when left out. */
  readonly maxWorkers?: number;
}

/**
 * A `ToolScriptIsolate` that runs each script in the QuickJS isolate inside
 * a dedicated Web Worker of its own (ADR "Halonic ToolScript" 2.2), so a
 * busy script never holds the page. It takes **no host functions**: a
 * request with any is refused with `toolscript.failed`, as is an input
 * holding a secret handle, so nothing can be called through the worker.
 * That fits rule steps, which run with `functions: {}`.
 *
 * The parent checks every result itself and terminates the worker at its
 * CPU limit plus a short grace, at its wall clock, on cancel, and when the
 * run ends. At most `maxWorkers` run at once; the CPU and wall-clock limits
 * start when a run's worker has started, not while it waits for its turn.
 *
 * @example
 * const isolate = createWebWorkerToolScriptIsolate({ workerUrl: new URL("/toolscript-worker.js", location.href) });
 * const result = await isolate.run({ runId, code, input, functions: {}, limits: isolate.limits });
 */
export function createWebWorkerToolScriptIsolate(
  options: WebWorkerToolScriptIsolateOptions,
): ToolScriptIsolate {
  return workerIsolate(options, {
    entry: options.workerUrl,
    startWorker,
    startLimitMs: workerStartLimitMs,
  });
}

/** {@link createWebWorkerToolScriptIsolate} with its workers at `place`; tests give their own. */
export function workerIsolate(
  options: Omit<WebWorkerToolScriptIsolateOptions, "workerUrl">,
  place: WorkerPlace,
): ToolScriptIsolate {
  const limits = options.limits ?? toolScriptDefaultLimits.agent;
  const slots = new WorkerSlots(options.maxWorkers ?? defaultWorkerLimit());
  return {
    limits,
    run: async (request) => {
      const runLimits = effectiveToolScriptLimits(limits, request.limits);
      const refusal = refusalOf(request, runLimits);
      if (refusal !== undefined) return refusal;
      const release = await slots.take(request.signal);
      if (release === undefined) return failedRun("toolscript.cancelled", runLimits);
      try {
        return await runInWorker(
          place,
          {
            type: "run",
            runId: request.runId,
            code: request.code,
            input: JSON.stringify(request.input),
            limits: runLimits,
          },
          request.signal,
        );
      } finally {
        release();
      }
    },
  };
}
