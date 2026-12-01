// Runs the rules of `rule` states (requirement `engine.rule-state`), one per
// `rule:` timer, in a fresh ToolScript isolate each time. A rule is pure, so
// a timer delivered again after a restart runs it again with nothing lost.

import {
  type BlobStore,
  effectiveToolScriptLimits,
  type RunStore,
  type ToolScriptIsolate,
  type ToolScriptIsolateResult,
  type ToolScriptIsolateValue,
  toolScriptDefaultLimits,
} from "@halonicjs/ports";
import { StopSource } from "@halonicjs/std";
import type { DecideInput } from "../kernel/decide-types.ts";
import { definitionsOf } from "../kernel/kept-definitions.ts";
import { type RuleCall, type RuleResult, ruleCallOf } from "../kernel/rule-call.ts";
import { hasEnded } from "../kernel/run-state.ts";
import { readRun } from "../kernel/step.ts";
import type { AbortOnStop } from "./abort-on-stop.ts";

/** What the rule runner needs from the local runs. */
export interface RunRulesOptions {
  readonly store: Pick<RunStore, "events" | "snapshot">;
  /** Where the run's definitions are kept, with its rules' code. */
  readonly blobs: Pick<BlobStore, "get">;
  /** Without it, no `run-rule` effect gets this far: the run fails at the rule step. */
  readonly isolate: ToolScriptIsolate | undefined;
  /**
   * Gives a rule's stop to the isolate as an `AbortSignal`. Without it, a
   * stopped rule runs to its end: on a cancel its result is recorded, and the
   * ended run ignores it; on the engine's close it isn't recorded.
   */
  readonly abortOnStop: AbortOnStop | undefined;
  /** Records an input for a run; one the run no longer takes changes nothing. */
  record(runId: string, input: DecideInput): Promise<void>;
  /** The time now, as an ISO string. */
  now(): string;
  /** True once the engine is closing: a result that arrives then isn't recorded. */
  isClosed(): boolean;
}

/** Runs the rule a run waits on, and records its result. */
export class RunRules {
  readonly #options: RunRulesOptions;
  /**
   * The calls running now, so a timer delivered twice runs the rule once,
   * each with what stops it: a cancelled run or the engine's close.
   */
  readonly #running = new Map<string, { readonly runId: string; readonly stop: StopSource }>();

  constructor(options: RunRulesOptions) {
    this.#options = options;
  }

  /** Runs the call `callId` of `runId`, when the run still waits on it. */
  async run(runId: string, callId: string): Promise<void> {
    // A timer that fires just before `close()` gets here after `stopAll()`:
    // its fresh stop would never be told to stop, so it starts no worker.
    if (this.#options.isClosed()) return;
    const slot = JSON.stringify([runId, callId]);
    if (this.#running.has(slot)) return;
    const stop = new StopSource();
    this.#running.set(slot, { runId, stop });
    try {
      const run = await readRun(this.#options.store, runId);
      if (run === null || hasEnded(run.status)) return;
      const definitions = await definitionsOf(this.#options.blobs, run.definitionsVersion);
      const call = ruleCallOf(run, definitions, callId);
      if (call === null) return;
      const result = await this.#resultOf(runId, call, stop);
      if (this.#options.isClosed()) return;
      await this.#options.record(runId, {
        type: "effect-done",
        at: this.#options.now(),
        callId,
        result,
      });
    } finally {
      this.#running.delete(slot);
    }
  }

  /** Stops the rules of `runId` running or waiting for the isolate: their results aren't recorded. */
  stop(runId: string): void {
    for (const running of this.#running.values()) {
      if (running.runId === runId) running.stop.stop(new Error("The run was cancelled."));
    }
  }

  /** Stops every rule running or waiting for the isolate, when the engine closes. */
  stopAll(): void {
    for (const running of this.#running.values()) {
      running.stop.stop(new Error("The engine stopped."));
    }
  }

  /**
   * The rule's run in the isolate, with no host functions and the agent
   * limits of the ToolScript ADR: the isolate's own limits, lowered to those.
   * A stop ends it, and its wait for the isolate, as `toolscript.cancelled`.
   */
  async #resultOf(runId: string, call: RuleCall, stop: StopSource): Promise<RuleResult> {
    const { isolate, abortOnStop } = this.#options;
    const { code } = call;
    if (code === undefined) {
      const message = `The rule file "${call.rule}" isn't among the definitions this run started with.`;
      return { type: "rule", reason: "rule.missing", message };
    }
    if (isolate === undefined) {
      return { type: "rule", reason: "rule.not-run", message: "This engine has no isolate." };
    }
    try {
      const runRule = (signal?: AbortSignal): Promise<ToolScriptIsolateResult> =>
        isolate.run({
          runId: `${runId}:${call.callId}`,
          code,
          input: call.input as ToolScriptIsolateValue,
          functions: {},
          limits: effectiveToolScriptLimits(isolate.limits, toolScriptDefaultLimits.agent),
          ...(signal === undefined ? {} : { signal }),
        });
      const outcome = await (abortOnStop === undefined
        ? runRule()
        : abortOnStop(stop.signal, runRule));
      if (outcome.ok) return { type: "rule", output: outcome.output };
      const message = outcome.message === undefined ? {} : { message: outcome.message };
      return { type: "rule", reason: outcome.reason, ...message };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { type: "rule", reason: "rule.not-run", message };
    }
  }
}
