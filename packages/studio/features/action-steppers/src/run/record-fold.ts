/**
 * Reads a request's record back (`action-steppers.run`): how each step stands, how the request
 * ended, and the answer the requester gets. The record is the one place the stepper keeps this,
 * so a request opened again resumes where it stopped (HAL-17491 6.3).
 */
import type {
  ActionOutcome,
  ActionRecordEvent,
  ActionStepFailedEvent,
  ActionStepFailure,
} from "@halonicjs/events";
import type { ActionResultAnswer, ActionResultStep } from "@halonicjs/ports";
import type { StepOutcome } from "../stepper-view.ts";

type StepEvent = Extract<
  ActionRecordEvent,
  {
    type:
      | "action.step.started"
      | "action.step.succeeded"
      | "action.step.failed"
      | "action.step.skipped";
  }
>;

/** What the record says about a request: each step's last event and, once it ended, how. */
export interface RecordState {
  readonly steps: ReadonlyMap<number, StepEvent>;
  readonly finished: ActionOutcome | undefined;
}

/** Folds a record, oldest first, into each step's last event and the request's end. */
export function foldRecord(events: readonly ActionRecordEvent[]): RecordState {
  const steps = new Map<number, StepEvent>();
  let finished: ActionOutcome | undefined;
  for (const event of events) {
    if (event.type === "action.finished") finished = event.outcome;
    else if ("step" in event) steps.set(event.step, event);
  }
  return { steps, finished };
}

/** The failure in plain words, when the service gave no message of its own. */
const failureWords: Readonly<Record<ActionStepFailure, string>> = {
  "service-error": "The service gave no reason.",
  refused: "Halonic didn't send it: it doesn't match the reviewed step.",
  unreachable: "The service didn't answer.",
  malformed: "Its values no longer fit the reviewed step.",
  "state-changed": "What the requester saw has changed since they asked.",
  "more-than-one": "The service found more than one match, and this step works on exactly one.",
  unreadable: "The service's answer couldn't be read.",
};

/** How the step the stepper didn't send shows, once its check read a state the requester didn't see. */
export const stateChangedOutcome: StepOutcome = {
  kind: "failed",
  message: failureWords["state-changed"],
};

/** A failure with the service's own message quotes it with the status; otherwise it says why in Halonic's words. */
function failedOutcome(event: ActionStepFailedEvent): StepOutcome {
  if (event.error !== undefined) {
    return { kind: "failed", status: event.status, message: event.error };
  }
  // The service answered, so its status stays for Copy details; the line names the service itself.
  if (event.failure === "more-than-one" || event.failure === "unreadable") {
    const message = failureWords[event.failure];
    return { kind: "failed", status: event.status, message, unusable: event.failure };
  }
  const status = event.status === undefined ? "" : ` (status ${event.status})`;
  return { kind: "failed", message: `${failureWords[event.failure]}${status}` };
}

/**
 * How a step shows. A step that only started is pending again: the user cancelled the shell's
 * dialog, or opened a guided step's page and hasn't said it's done.
 */
export function stepOutcome(event: StepEvent | undefined): StepOutcome {
  switch (event?.type) {
    case "action.step.succeeded":
      return { kind: "succeeded" };
    case "action.step.failed":
      return failedOutcome(event);
    case "action.step.skipped":
      return { kind: "skipped" };
    default:
      return { kind: "pending" };
  }
}

/** One step's line in the answer, or `undefined` for a step that never ended. */
function resultStep(
  event: StepEvent,
  secretSetOn: string | undefined,
): ActionResultStep | undefined {
  switch (event.type) {
    case "action.step.succeeded": {
      const step: ActionResultStep = { step: event.step, outcome: "succeeded" };
      // Without a status the user did it themselves, on the page or by hand.
      if (event.status === undefined) step.byHand = true;
      else step.status = event.status;
      // For a secret only when it was set: its value stayed in the shell's dialog.
      const kept = secretSetOn === undefined ? event.kept : { ...event.kept, secret: secretSetOn };
      if (Object.keys(kept).length > 0) step.kept = kept;
      return step;
    }
    case "action.step.failed": {
      const step: ActionResultStep = {
        step: event.step,
        outcome: "failed",
        failure: event.failure,
      };
      if (event.status !== undefined) step.status = event.status;
      if (event.error !== undefined) step.error = { untrusted: true, text: event.error };
      return step;
    }
    case "action.step.skipped":
      return { step: event.step, outcome: "skipped" };
    default:
      return undefined;
  }
}

/**
 * The `action-result` answer for a request that ended with `outcome` (HAL-17491 1.3, step 5): each
 * step that ended, in order, with its status and kept fields. A step in `secretSteps` says only
 * "set on <day>". Declined and expired requests list no steps, as the answer's check demands.
 * Once a step is listed as failed with `state-changed`, no step lists a kept field or a service's
 * words ({@link withoutReadValues}).
 *
 * @param day - the day the stepper ended, such as "25 Nov 2026", from the injected clock
 * @param stateChanged - the steps listed as failed with `state-changed` instead of what the record
 *   says: the step the stepper didn't send because its check read a state other than the
 *   requester's `expect`, and a check whose `changedAfterStart` time isn't after the start
 */
export function resultAnswer(
  state: RecordState,
  outcome: ActionOutcome,
  secretSteps: ReadonlySet<number>,
  day: string,
  stateChanged: readonly number[] = [],
): ActionResultAnswer {
  if (outcome === "declined" || outcome === "expired")
    return { kind: "action-result", outcome, steps: [] };
  const steps: ActionResultStep[] = [...state.steps.values()]
    .filter((event) => !stateChanged.includes(event.step))
    .flatMap(
      (event) => resultStep(event, secretSteps.has(event.step) ? `set on ${day}` : undefined) ?? [],
    );
  for (const step of stateChanged)
    steps.push({ step, outcome: "failed", failure: "state-changed" });
  steps.sort((first, second) => first.step - second.step);
  return withoutReadValues({ kind: "action-result", outcome, steps });
}

/**
 * The answer as it may leave this computer (decision on HAL-22456). A step failed with
 * `state-changed` means a gate stopped the request, so the user never approved that step and
 * nothing a step read goes to the requester: no kept field and none of a service's own words, of
 * any step. An answer no gate stopped is returned as it is.
 *
 * @example
 * withoutReadValues({ kind: "action-result", outcome: "failed", steps: [
 *   { step: 1, outcome: "succeeded", status: 200, kept: { content: "203.0.113.7" } },
 *   { step: 2, outcome: "failed", failure: "state-changed" },
 * ] }).steps[0]; // => { step: 1, outcome: "succeeded", status: 200 }
 */
export function withoutReadValues(answer: ActionResultAnswer): ActionResultAnswer {
  if (!answer.steps.some((step) => step.failure === "state-changed")) return answer;
  return { ...answer, steps: answer.steps.map(outcomeOnly) };
}

/**
 * The step with only what Studio itself decided or counted: its number, outcome, status and
 * failure, and that the user did it by hand. Fields are copied by name, so a field the answer
 * gains later stays here until someone lists it.
 */
function outcomeOnly(from: ActionResultStep): ActionResultStep {
  const step: ActionResultStep = { step: from.step, outcome: from.outcome };
  if (from.status !== undefined) step.status = from.status;
  if (from.failure !== undefined) step.failure = from.failure;
  if (from.byHand === true) step.byHand = true;
  return step;
}

/**
 * How a request ends when the user stops it: declined when nothing ran, failed when some steps
 * did, since a declined answer may list no steps.
 */
export function stoppedOutcome(state: RecordState): ActionOutcome {
  const ran = [...state.steps.values()].some((event) => event.type !== "action.step.started");
  return ran ? "failed" : "declined";
}

/** The day as the answer says it, such as "25 Nov 2026", in UTC so every machine says the same. */
export function answerDay(now: Date): string {
  return now.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
