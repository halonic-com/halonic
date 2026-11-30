// What one tick of the routine scheduler did ({@link RoutineTickResult}),
// apart from the scheduler, so the parts that build the result read it
// without the scheduler.

import type { RunSummary } from "@halonicjs/events";
import type { CommandFailure } from "./boundary-schema.ts";
import type { UnavailableTime } from "./routine-targets.ts";

/** A due run and what went wrong with it: its start, or storing its due time as the last run. */
export interface RoutineFailure {
  key: string;
  /** ISO time the run was due. */
  at: string;
  error: Error;
}

/** A due time of a routine that a tick didn't start. */
export interface RoutineTime {
  key: string;
  /** ISO time the run was due. */
  at: string;
}

/** What one tick did. */
export interface RoutineTickResult {
  started: RunSummary[];
  /** Due runs that did not start. */
  failed: RoutineFailure[];
  /**
   * Runs that started (they are in `started` too) whose due time was not
   * stored as the routine's last run, so its next run may get an older
   * `{{trigger.lastRun}}`.
   */
  lastRunNotSaved: RoutineFailure[];
  /** Every due time waiting in the queue after the tick (`overlap: queue`), oldest first per routine. */
  queued: RoutineTime[];
  /** Due times dropped because a run of the routine was going (`overlap: skip`) or its queue was full. */
  skipped: RoutineTime[];
  /**
   * Signal starts the loop guard refused (`signal-loop` skips): the signal
   * came from a loop of routines, or the guard couldn't check its chain.
   */
  refusedLoops: RoutineTime[];
  /** Due times whose target can't be started (`targetUnavailable`), recorded as `target-unavailable` skips. */
  unavailable: UnavailableTime[];
  /** Routines whose skip records this tick added to, so a host can tell a page that shows them. */
  skipsSaved: string[];
  /** Routines whose skipped times this tick could not add to their skip records. */
  skipsNotSaved: { key: string; error: Error }[];
}

/** A new empty result each time, so no caller can change another's. */
export const nothing = (): RoutineTickResult => ({
  started: [],
  failed: [],
  lastRunNotSaved: [],
  queued: [],
  skipped: [],
  refusedLoops: [],
  unavailable: [],
  skipsSaved: [],
  skipsNotSaved: [],
});

/** A due run as a {@link RoutineTime}. */
export function timeOf(run: { key: string; at: Date }): RoutineTime {
  return { key: run.key, at: run.at.toISOString() };
}

/** What was thrown, as an `Error`. */
export function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/** A {@link RoutineFailure} as plain data: the error's name and message instead of the error. */
export interface RoutineFailureData {
  key: string;
  /** ISO time the run was due. */
  at: string;
  error: CommandFailure;
}

/**
 * The `routines.ticked` event: a {@link RoutineTickResult} at an ISO time,
 * with each error as plain data, so a client in another process receives it.
 */
export type RoutineTickEvent = Omit<
  RoutineTickResult,
  "failed" | "lastRunNotSaved" | "skipsNotSaved"
> & {
  at: string;
  failed: RoutineFailureData[];
  lastRunNotSaved: RoutineFailureData[];
  skipsNotSaved: { key: string; error: CommandFailure }[];
};

function errorData(error: Error): CommandFailure {
  return { name: error.name, message: error.message };
}

/** A tick's result as its `routines.ticked` event. */
export function tickEventOf(result: RoutineTickResult, at: string): RoutineTickEvent {
  const failureData = ({ key, at: due, error }: RoutineFailure): RoutineFailureData => ({
    key,
    at: due,
    error: errorData(error),
  });
  return {
    ...result,
    at,
    failed: result.failed.map(failureData),
    lastRunNotSaved: result.lastRunNotSaved.map(failureData),
    skipsNotSaved: result.skipsNotSaved.map(({ key, error }) => ({ key, error: errorData(error) })),
  };
}
