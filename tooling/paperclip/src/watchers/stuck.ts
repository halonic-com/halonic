import { amsterdamTime } from "../amsterdam-time.ts";

/**
 * Two task watchers that moved here from the project watchers (watch.py,
 * HAL-18281): `stuck`, a task in progress that nobody touched for hours, and
 * the runaway rule, a task that gets far more runs in a day than a builder's
 * heartbeat gives it. Both report once to the Improvements task. Rules only,
 * no I/O: `stuck-run.ts` reads Paperclip and writes the report.
 *
 * A report carries identifiers, times and counts, never a title, description
 * or comment text, so nothing an agent wrote reaches the Improvements task
 * through the plugin (the board check's stale rule does the same, HAL-17732).
 */

const hourMs = 3_600_000;
const dayMs = 24 * hourMs;

/** What the two rules read about one open task, from the pass's task listing. */
export interface WatchedTask {
  readonly id: string;
  readonly identifier: string;
  /** Its Paperclip status; unset when unknown, which never counts as in progress. */
  readonly status?: string;
  readonly running: boolean;
  /** The id of its working run; unset without one. */
  readonly runId?: string;
  /** Its last run, comment or status change, ISO; null when Paperclip doesn't say. */
  readonly lastActivityAt?: string | null;
}

/** What the `stuck` rule knows about a task from the pass's snapshot, at no cost. */
export interface SnapshotFacts {
  /** It has an open pull request in the snapshot. */
  readonly openPull: boolean;
  /**
   * Its project's repository wasn't read this pass (the reader can't reach
   * it): its pull requests are unknown, which isn't the same as none.
   */
  readonly unreadRepo: boolean;
}

/** What the `stuck` rule reads from Paperclip about a task, only when the snapshot doesn't settle it. */
export interface ReadFacts {
  /** A task in its `blocked by` isn't done or cancelled. */
  readonly openBlocker: boolean;
  /** Its newest comment among the last few, ISO; undefined without one. */
  readonly newestCommentAt: string | undefined;
}

export type StuckFacts = SnapshotFacts & ReadFacts;

/** What `stuck` keeps between passes: each reported task with the idle stretch it was reported for. */
export interface StuckState {
  readonly version: 1;
  readonly reported: Readonly<Record<string, string>>;
}

export const emptyStuck: StuckState = { version: 1, reported: {} };

/** One stuck task in a report. */
export interface StuckTask {
  readonly identifier: string;
  readonly idleSince: string;
  readonly hours: number;
}

function newest(...times: readonly (string | null | undefined)[]): string | undefined {
  return times
    .filter((time): time is string => typeof time === "string" && !Number.isNaN(Date.parse(time)))
    .reduce<string | undefined>(
      (found, time) => (found === undefined || Date.parse(time) > Date.parse(found) ? time : found),
      undefined,
    );
}

/** Whether a task sat idle for at least `hours` before `now`, by the listing's time alone. */
function idleFor(task: WatchedTask, now: Date, hours: number): boolean {
  const since = task.lastActivityAt;
  return since != null && now.getTime() - Date.parse(since) >= hours * hourMs;
}

/**
 * Since when one task has been stuck (ISO), "unreadable" when its reads
 * failed, or undefined when it isn't stuck. The snapshot's facts come before
 * the reads.
 */
async function stuckVerdict(
  task: WatchedTask,
  input: {
    readonly seen: (task: WatchedTask) => SnapshotFacts;
    readonly read: (task: WatchedTask) => Promise<ReadFacts | undefined>;
    readonly hours: number;
    readonly now: Date;
  },
): Promise<string | "unreadable" | undefined> {
  const { seen, read, hours, now } = input;
  if (task.status !== "in_progress" || task.running || !idleFor(task, now, hours)) {
    return undefined;
  }
  const known = seen(task);
  if (known.openPull || known.unreadRepo) {
    return undefined;
  }
  const found = await read(task);
  if (found === undefined) {
    return "unreadable";
  }
  const idleSince = newest(task.lastActivityAt, found.newestCommentAt);
  const idleLongEnough =
    idleSince !== undefined && now.getTime() - Date.parse(idleSince) >= hours * hourMs;
  return idleLongEnough && !found.openBlocker ? idleSince : undefined;
}

/**
 * The stuck tasks due in this pass and the state to save. Only a task in
 * progress, with no run, that the listing shows idle long enough is looked
 * at; the snapshot's facts come first, and `read` runs only when they don't
 * settle it, so a pass costs reads for those few. A task `read` couldn't
 * read (undefined) is skipped this pass and keeps what was saved for it. A
 * task is reported once per idle stretch: a run, comment or status change
 * starts a new one.
 */
export async function stuckPass(
  before: StuckState,
  input: {
    readonly tasks: readonly WatchedTask[];
    readonly seen: (task: WatchedTask) => SnapshotFacts;
    readonly read: (task: WatchedTask) => Promise<ReadFacts | undefined>;
    readonly hours: number;
    readonly now: Date;
  },
): Promise<{ readonly reports: readonly StuckTask[]; readonly state: StuckState }> {
  const { tasks, hours, now } = input;
  const reported: Record<string, string> = {};
  const reports: StuckTask[] = [];
  for (const task of tasks) {
    const verdict = await stuckVerdict(task, input);
    if (verdict === "unreadable") {
      const kept = before.reported[task.id];
      if (kept !== undefined) {
        reported[task.id] = kept;
      }
      continue;
    }
    if (verdict === undefined) {
      continue;
    }
    const idleSince = verdict;
    reported[task.id] = idleSince;
    if (before.reported[task.id] !== idleSince) {
      const idleHours = Math.floor((now.getTime() - Date.parse(idleSince)) / hourMs);
      reports.push({ identifier: task.identifier, idleSince, hours: idleHours });
    }
  }
  return { reports, state: { version: 1, reported } };
}

/** The `stuck` report's comment for the Improvements task. */
export function stuckText(reports: readonly StuckTask[], hours: number): string {
  const count = reports.length === 1 ? "1 task has" : `${reports.length} tasks have`;
  return [
    `Stuck: ${count} been \`in_progress\` with no run, comment or status change for ${hours} hours or more, with no open pull request and no open blocker:`,
    ...reports.map(
      (report) =>
        `- ${report.identifier}: idle since ${amsterdamTime(report.idleSince)} (${report.hours} h)`,
    ),
  ].join("\n");
}

/** One run seen on a task. */
interface SeenRun {
  readonly run: string;
  readonly at: string;
}

/** What the runaway rule keeps between passes: each task's runs of the last 24 hours, and when it was reported. */
export interface RunawayState {
  readonly version: 1;
  readonly runs: Readonly<Record<string, readonly SeenRun[]>>;
  readonly reported: Readonly<Record<string, string>>;
}

export const emptyRunaway: RunawayState = { version: 1, runs: {}, reported: {} };

/** One runaway task in a report. */
export interface RunawayTask {
  readonly identifier: string;
  readonly runs: number;
}

/**
 * The runaway tasks due in this pass and the state to save. It counts the
 * distinct working runs the passes saw on each task over the last 24 hours;
 * a run shorter than the gap between passes is missed, so the count is a
 * floor. A task over `limit` is reported once, then not again for 24 hours.
 */
export function runawayPass(
  before: RunawayState,
  input: { readonly tasks: readonly WatchedTask[]; readonly limit: number; readonly now: Date },
): { readonly reports: readonly RunawayTask[]; readonly state: RunawayState } {
  const { tasks, limit, now } = input;
  const recent = (at: string) => now.getTime() - Date.parse(at) < dayMs;
  const runs: Record<string, readonly SeenRun[]> = {};
  const reported: Record<string, string> = {};
  const reports: RunawayTask[] = [];
  for (const task of tasks) {
    const seen = (before.runs[task.id] ?? []).filter((each) => recent(each.at));
    const known = task.runId === undefined || seen.some((each) => each.run === task.runId);
    const all = known ? seen : [...seen, { run: task.runId ?? "", at: now.toISOString() }];
    if (all.length > 0) {
      runs[task.id] = all;
    }
    const last = before.reported[task.id];
    if (last !== undefined && recent(last)) {
      reported[task.id] = last;
    } else if (all.length > limit) {
      reported[task.id] = now.toISOString();
      reports.push({ identifier: task.identifier, runs: all.length });
    }
  }
  return { reports, state: { version: 1, runs, reported } };
}

/** The runaway report's comment for the Improvements task. */
export function runawayText(reports: readonly RunawayTask[], limit: number): string {
  const count = reports.length === 1 ? "1 task has" : `${reports.length} tasks have`;
  return [
    `Runaway: ${count} had more than ${limit} runs in the last 24 hours:`,
    ...reports.map((report) => `- ${report.identifier}: ${report.runs} runs`),
  ].join("\n");
}
