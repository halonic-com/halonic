import type { PullHistory } from "./history.ts";

/**
 * Moves a pull request's history in time, for the CI time levers
 * (HAL-21818): a lever says which minutes a pull request would not have
 * waited, or would have waited longer, and every time in its history moves
 * with them, so the measurements (`measure.ts`) run on it unchanged.
 */

/**
 * Minutes taken out of a pull request's history, ending at `at`: what
 * happened in them happens at their start, and everything after `at` moves
 * earlier by `minutes`. Negative minutes add a wait at `at` instead, and
 * everything from `at` on moves later.
 */
export interface Cut {
  readonly at: string;
  readonly minutes: number;
}

const minute = 60_000;

/** Where `cut` moves the time `time` (epoch milliseconds); never reorders two times. */
function moved(time: number, cut: { readonly at: number; readonly minutes: number }): number {
  if (cut.minutes < 0) {
    return time >= cut.at ? time - cut.minutes * minute : time;
  }
  const start = cut.at - cut.minutes * minute;
  return time - Math.min(Math.max(time - start, 0), cut.minutes * minute);
}

/**
 * `pull` with `cuts` made, the latest first so each is made where it was
 * measured. At one time an added wait comes before a cut, so both move
 * that time whatever order the lever gave them in. Every time comes back in
 * the same ISO form, so the measurements can compare them as text.
 */
export function retime(pull: PullHistory, cuts: readonly Cut[]): PullHistory {
  const ordered = cuts
    .filter((cut) => cut.minutes !== 0)
    .map((cut) => ({ at: Date.parse(cut.at), minutes: cut.minutes }))
    .sort((a, b) => b.at - a.at || a.minutes - b.minutes);
  const at = (time: string) =>
    new Date(ordered.reduce((each, cut) => moved(each, cut), Date.parse(time))).toISOString();
  return {
    ...pull,
    createdAt: at(pull.createdAt),
    readyAt: at(pull.readyAt),
    mergedAt: at(pull.mergedAt),
    heads: pull.heads.map((head) => ({ ...head, at: at(head.at) })),
    runs: pull.runs.map((run) => ({
      ...run,
      createdAt: at(run.createdAt),
      completedAt: run.completedAt === null ? null : at(run.completedAt),
    })),
    approvals: pull.approvals.map((approval) => ({ ...approval, at: at(approval.at) })),
    changeRequests: pull.changeRequests.map(at),
    queue: pull.queue.map((event) => ({ ...event, at: at(event.at) })),
  };
}
