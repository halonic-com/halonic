/**
 * The stepper run's stop on a definition's `requires` rules (`action-steppers.shell-check-gate`)
 * and on its `requiredExpect` names and parameter rules (`action-steppers.shell-gate-request`):
 * before a step runs, the checks before it must have run and kept what the definition requires,
 * a rule with `equalsParameter` must find the request's parameter, and the request's `expect` must
 * name what each check requires. A broken rule stops the request the same way a changed `expect`
 * does (`expect-stop.ts`), with the definition's own reason. The record is the one place kept
 * values live, so a request opened again stops in the same place.
 */
import {
  checkStepGate,
  type GateResult,
  type KeptByStep,
  type StepperCatalog,
} from "@halonicjs/action-steppers";
import type { ActionKeptValue } from "@halonicjs/events";
import type { InboxActionRequest } from "@halonicjs/ports";
import { nextStep, type StepperView } from "../stepper-view.ts";
import { type ExpectStop, expectStop, stoppedView } from "./expect-stop.ts";
import type { RecordState } from "./record-fold.ts";

/** What each step that succeeded kept, by step number. */
function keptByStep(record: RecordState): KeptByStep {
  const kept = new Map<number, Readonly<Record<string, ActionKeptValue>>>();
  for (const [step, event] of record.steps) {
    if (event.type === "action.step.succeeded") kept.set(step, event.kept);
  }
  return kept;
}

/** Whether step `step` may run after the checks before it, from the record. */
export function gateRefusal(
  catalog: StepperCatalog,
  action: InboxActionRequest,
  step: number,
  record: RecordState,
): GateResult {
  const { definition: id, version } = action;
  const definition = catalog.definition(id, version) ?? catalog.stepType(id, version);
  // The review already refused a request whose definition isn't in the catalog.
  if (definition === undefined) return { ok: true };
  // A rule comparing a kept value with a parameter fails closed without them.
  return checkStepGate(
    definition,
    step,
    action.expect ?? {},
    keptByStep(record),
    action.parameters,
  );
}

/**
 * The stop for the next step when a check before it broke one of the definition's `requires`
 * rules, didn't read a field one names, or the request's `expect` lacks a field the check
 * requires; `undefined` otherwise. A check that hasn't run yet doesn't stop the request: it only
 * keeps the step after it from being sent.
 */
function requiresStop(
  catalog: StepperCatalog,
  action: InboxActionRequest,
  next: number,
  record: RecordState,
): ExpectStop | undefined {
  const gate = gateRefusal(catalog, action, next, record);
  // A changed `expect` value stops through `expectStop` already.
  if (gate.ok || gate.cause === "not-checked" || gate.cause === "expect") return undefined;
  return { message: gate.message, changes: [] };
}

/** What a stop after the checks reads from. */
export interface CheckStopInput {
  readonly catalog: StepperCatalog;
  readonly action: InboxActionRequest;
  /** What the checks kept, merged, or `undefined` while none has succeeded. */
  readonly current: Readonly<Record<string, ActionKeptValue>> | undefined;
  readonly record: RecordState;
}

/**
 * The view of a request its checks stopped, or `undefined` when nothing stopped it: a changed
 * `expect` first (`action-steppers.expect-stop`), then a missing `requiredExpect` name or a broken
 * `requires` rule, with a parameter or a fixed value. Those show their own sentence on the next
 * step, since what the requester saw may not have changed at all.
 *
 * A stop keeps the next step from being sent, so once no step is left nothing stops the request:
 * a check after the last change reads what the user just changed, which by then differs from what
 * the requester saw because the request asked for it (HAL-22481).
 */
export function stoppedByChecks(
  shown: StepperView,
  input: CheckStopInput,
): StepperView | undefined {
  const { catalog, action, current, record } = input;
  const next = nextStep(shown)?.number;
  if (next === undefined) return undefined;
  const changed = expectStop(action, current);
  if (changed !== undefined) return stoppedView(shown, changed);
  const stop = requiresStop(catalog, action, next, record);
  if (stop === undefined) return undefined;
  return stoppedView(shown, stop, { kind: "failed", message: stop.message });
}
