// A sandbox whose host keeps its own spend guard, such as the Cloudflare Worker's run container,
// refuses to open with the customer's plan stop (requirement `engine.sandbox-plan-refusal`). The
// harness step must fail with that `plan.*` code, not as a sandbox that broke.

import type { RunFailureCause } from "@halonicjs/events";
import { KindedError } from "@halonicjs/std";
import type { PlanStop } from "./meter.ts";

/**
 * The brand {@link isSandboxPlanRefusal} checks. A bundle may hold a second copy of this class,
 * so `instanceof` alone would miss an error the other copy made; `Symbol.for` is the same
 * symbol in every copy.
 */
const sandboxPlanRefusal: unique symbol = Symbol.for("halonic.engine.sandbox-plan-refusal");

/**
 * The error a sandbox's `open` throws when the customer's plan refuses the time it would run.
 * The engine passes it on unchanged, so the step fails with the plan stop's cause.
 *
 * @example
 * throw new SandboxPlanRefusedError(planLimitStop(reached));
 */
export class SandboxPlanRefusedError extends KindedError {
  readonly [sandboxPlanRefusal] = true;
  /** The plan's typed cause, such as `plan.cost` with what was used and the limit. */
  readonly failureCause: RunFailureCause;

  constructor(stop: PlanStop) {
    super("limit_reached", stop.error);
    this.failureCause = stop.cause;
  }
}

/** Whether `error` is a {@link SandboxPlanRefusedError}, from this copy of the engine or another. */
export function isSandboxPlanRefusal(error: unknown): error is SandboxPlanRefusedError {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { [sandboxPlanRefusal]?: unknown })[sandboxPlanRefusal] === true
  );
}
