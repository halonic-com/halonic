import { logLine, type PassContext } from "./context.ts";
import type { GateRow } from "./gate.ts";

/**
 * Releasing held pull requests in batches (HAL-17914). On 24 Nov a lifted
 * hold let 14 pull requests into the queue in one pass, and their merge
 * groups waited for the large runners together with the PR runs. Whatever
 * lifted the hold (main green again, a freeze or pause ending, the call
 * budget recovering), a pass that may enqueue more pull requests than the
 * runners have room for enqueues one batch, and the next batch waits until
 * the last one's merge groups have started.
 */

/** A candidate the fill would enqueue this pass, in fill order. */
export interface Admitted {
  readonly row: GateRow;
  /** Fast-track or the main-red fix: always goes in, and counts in the batch. */
  readonly exempt: boolean;
}

/** Workflow run statuses of a run that holds a runner or already ran. */
const startedStatuses = new Set(["in_progress", "completed"]);

/**
 * Free merge-queue runner slots less the jobs already waiting for one; at
 * least 1, so the queue never stops, and 1 when capacity couldn't be read.
 */
export function batchSize(context: PassContext): number {
  const { capacity } = context.snapshot;
  if (capacity === null || capacity.freeQueueSlots === null || capacity.waitingByLabel === null) {
    return 1;
  }
  const waiting = capacity.waitingByLabel[context.settings.queueRunnerLabel] ?? 0;
  return Math.max(1, capacity.freeQueueSlots - waiting);
}

/**
 * Whether a released pull request's merge group has started on a large
 * runner. Its group commit names the group GitHub formed last, so an older
 * group's runs don't count. A hosted job running (the `Built-on label` run,
 * CI's first jobs) doesn't either: only a started job on the queue runner
 * label does. When the jobs weren't read, any started run of the group
 * counts. One that left the queue (merged, taken out, or never got in)
 * holds nothing up.
 */
function started(context: PassContext, number: number): boolean {
  const { queue, mergeGroupRuns, groupJobLabels } = context.snapshot;
  const entry = queue.find((each) => each.number === number);
  if (entry === undefined) {
    return true;
  }
  const head = entry.groupHead;
  if (head === null) {
    return false;
  }
  if (groupJobLabels !== undefined) {
    return (groupJobLabels[head] ?? []).includes(context.settings.queueRunnerLabel);
  }
  return mergeGroupRuns.some((run) => run.headSha === head && startedStatuses.has(run.status));
}

/** The last batch's pull requests whose merge groups haven't started; clears the batch once all have. */
function unstarted(context: PassContext): number[] {
  const { state } = context;
  const batch = state.release;
  if (batch === null) {
    return [];
  }
  const left = batch.numbers.filter((number) => !started(context, number));
  if (left.length === 0) {
    state.release = null;
  }
  return left;
}

/** Records why each cut candidate waits, for the pass log and the not-queued note. */
function holdBack(context: PassContext, cut: readonly Admitted[], why: string): void {
  for (const each of cut) {
    context.waits.set(each.row.pull.number, { why });
  }
}

/** `#1,#2` for the log. */
function tags(list: readonly number[]): string {
  return list.map((number) => `#${number}`).join(",");
}

/** The pull request numbers of these candidates. */
function numbersOf(list: readonly Admitted[]): number[] {
  return list.map((each) => each.row.pull.number);
}

/**
 * Cuts the pass's candidates to one batch. Exempt ones always go; the rest
 * wait while an earlier batch's groups haven't started, and otherwise go up
 * to the batch size in fill order (fast-track, then the critical path by
 * `queue.prio`). A pass with no more candidates than the batch size starts
 * no release.
 */
export function releaseBatch(context: PassContext, admitted: readonly Admitted[]): Admitted[] {
  const waitingOn = unstarted(context);
  if (waitingOn.length > 0) {
    const cut = admitted.filter((each) => !each.exempt);
    if (cut.length > 0) {
      holdBack(
        context,
        cut,
        `released in batches: waits for ${tags(waitingOn)} to start on runners`,
      );
      logLine(context, "release", `RELEASE_WAIT ${tags(numbersOf(cut))} for ${tags(waitingOn)}`);
    }
    return admitted.filter((each) => each.exempt);
  }
  const size = batchSize(context);
  if (admitted.length <= size) {
    return [...admitted];
  }
  const go: Admitted[] = [];
  const cut: Admitted[] = [];
  for (const each of admitted) {
    if (each.exempt || go.length < size) {
      go.push(each);
    } else {
      cut.push(each);
    }
  }
  holdBack(
    context,
    cut,
    `released in batches of ${size} (free runner slots); goes in a later batch`,
  );
  context.state.release = { numbers: numbersOf(go), at: context.now.toISOString() };
  logLine(
    context,
    "release",
    `RELEASE batch=${tags(numbersOf(go))} size=${size} later=${tags(numbersOf(cut))}`,
  );
  return go;
}
