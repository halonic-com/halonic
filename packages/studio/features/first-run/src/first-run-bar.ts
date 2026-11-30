import { type FirstRunState, type FirstRunStep, firstRunSteps } from "./first-run-state.ts";

/** How the bar marks a step: ticked, the current ring-and-dot, a red cross, or still to come. */
export type BarMark = "done" | "current" | "failed" | "todo";

/** One step of the bar's strip. */
export interface BarStep {
  readonly step: FirstRunStep;
  /** 1 to 4, as the strip numbers it. */
  readonly number: number;
  readonly mark: BarMark;
}

/** The ways out the bar may show at its right; each shows once, and only here (first-run-flow 5). */
export type BarWayOut = "skip" | "something-wrong" | "set-up-later" | "cancel";

/**
 * The strip `1 Demo · 2 Model · 3 Run · 4 Approve` for a first run that is on
 * (`first-run.bar`): the steps before the current one ticked, the current one the ring-and-dot,
 * or a red cross on a failed run, and the rest still to come. While the run waits for you,
 * Approve is the current step.
 */
export function barSteps(state: Extract<FirstRunState, { kind: "on" }>): readonly BarStep[] {
  const current = firstRunSteps.indexOf(state.step);
  return firstRunSteps.map((step, index) => ({
    step,
    number: index + 1,
    mark: markOf(index, current, state.failed === true),
  }));
}

/** The strip on "You did it", after the first win: all four steps ticked (first-run-flow 8b.3). */
export function wonBarSteps(): readonly BarStep[] {
  return firstRunSteps.map((step, index) => ({ step, number: index + 1, mark: "done" }));
}

function markOf(index: number, current: number, failed: boolean): BarMark {
  if (index < current) return "done";
  if (index > current) return "todo";
  return failed ? "failed" : "current";
}

/**
 * How long a run goes before the bar offers **Something wrong?** next to **Cancel run**
 * (first-run-flow 3.4 and 5): a first run that takes this long may be stuck on the computer.
 */
export const SOMETHING_WRONG_AFTER_MS = 10_000;

/** Whether the first run is at Run and its run is going: not failed, cancelled or rejected. */
export function isRunGoing(state: Extract<FirstRunState, { kind: "on" }>): boolean {
  return state.step === "run" && state.failed !== true && state.ended !== true;
}

/**
 * The ways out at the bar's right for the step the first run is at, in the order they show
 * (first-run-flow 5): **Skip, I'll explore** on the demo screen; **Something wrong?**, which opens
 * Check this computer, and **Set up later** on Pick a model; while the run is going,
 * **Something wrong?** once it has gone {@link SOMETHING_WRONG_AFTER_MS} (`goingLong`) and
 * **Cancel run** where the engine can cancel one (`canCancel`); and **Something wrong?** at once
 * after the run failed, and while it waits for your answer.
 */
export function barWayOut(
  state: Extract<FirstRunState, { kind: "on" }>,
  canCancel: boolean,
  goingLong = false,
): readonly BarWayOut[] {
  switch (state.step) {
    case "demo":
      return ["skip"];
    case "model":
      return ["something-wrong", "set-up-later"];
    case "approve":
      return ["something-wrong"];
    case "run":
      if (state.failed === true) return ["something-wrong"];
      // Cancelled or rejected is no fault: the guide card's Run again is the way on.
      if (state.ended === true) return [];
      return [
        ...(goingLong ? ["something-wrong" as const] : []),
        ...(canCancel ? ["cancel" as const] : []),
      ];
  }
}
