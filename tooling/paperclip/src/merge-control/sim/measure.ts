import { type HeadCause, type HeadChange, headChanges } from "./causes.ts";
import { minutesBetween, percentile } from "./day.ts";
import { type PullHistory, type RedKind, sameSha } from "./history.ts";

/**
 * The merge-time report's measurements (HAL-17891) from pull request
 * histories: the five stages that add up to "ready → merged", the headline
 * numbers, the cause of each extra round and the merge-queue waits.
 */

/** The report's stages, in order; each starts where the one before ends. */
export const stageNames = [
  "readyToLastPush",
  "lastPushToGreen",
  "greenToApproval",
  "approvedToQueued",
  "queuedToMerged",
] as const;

/** One stage name. */
export type StageName = (typeof stageNames)[number];

/** One pull request's stage times in minutes, and the total. */
export interface PullStages {
  readonly number: number;
  readonly fastTrack: boolean;
  readonly total: number;
  readonly stages: Readonly<Record<StageName, number>>;
  /** It had a green run on the head that merged and a merge-queue entry. */
  readonly complete: boolean;
}

const later = (a: string, b: string) => (a > b ? a : b);

/**
 * The stage times of one pull request: ready, then its last push, the
 * final head's first green run started at or after "ready", the last approval of that head, its last
 * queue entry and the merge, each at least the time before it.
 */
export function pullStages(pull: PullHistory): PullStages {
  const final = pull.heads.at(-1);
  const lastPush = later(pull.readyAt, final?.at ?? pull.readyAt);
  // A draft's light run is green too; the report's B is the full run, which starts at "ready".
  const green = pull.runs
    .filter(
      (run) =>
        final !== undefined &&
        sameSha(run.head, final.sha) &&
        run.conclusion === "success" &&
        run.createdAt >= pull.readyAt,
    )
    .map((run) => run.completedAt ?? run.createdAt)
    .sort()[0];
  const queued = pull.queue
    .filter((event) => event.kind === "added" && event.at <= pull.mergedAt)
    .at(-1)?.at;
  const approval = pull.approvals
    .filter(
      (each) =>
        final !== undefined &&
        sameSha(each.head, final.sha) &&
        each.at <= (queued ?? pull.mergedAt),
    )
    .map((each) => each.at)
    .sort()
    .at(-1);
  const times = [
    pull.readyAt,
    lastPush,
    green ?? lastPush,
    approval ?? lastPush,
    queued ?? pull.mergedAt,
    pull.mergedAt,
  ];
  for (let index = 1; index < times.length; index += 1) {
    times[index] = later(times[index - 1] ?? "", times[index] ?? "");
  }
  const stage = (index: number) => minutesBetween(times[index] ?? "", times[index + 1] ?? "");
  return {
    number: pull.number,
    fastTrack: pull.fastTrack,
    total: minutesBetween(pull.readyAt, pull.mergedAt),
    stages: Object.fromEntries(stageNames.map((name, index) => [name, stage(index)])) as Record<
      StageName,
      number
    >,
    complete: green !== undefined && queued !== undefined,
  };
}

/** Median, 75th and 90th percentile and mean, in minutes, rounded to a tenth. */
export interface Distribution {
  readonly median: number;
  readonly p75: number;
  readonly p90: number;
  readonly mean: number;
}

const tenth = (value: number) => Math.round(value * 10) / 10;

/** The distribution of `values`; zeros when there are none. */
export function distributionOf(values: readonly number[]): Distribution {
  const mean =
    values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    median: tenth(percentile(values, 0.5) ?? 0),
    p75: tenth(percentile(values, 0.75) ?? 0),
    p90: tenth(percentile(values, 0.9) ?? 0),
    mean: tenth(mean),
  };
}

/** The numbers the report leads with (its section 1). Shares are 0–1. */
export interface Headline {
  readonly pulls: number;
  readonly medianReadyToMerged: number;
  readonly medianRunsPerPull: number;
  readonly meanHeadsPerPull: number;
  /** Merged on the only head it ever had, queued once. */
  readonly firstHeadShare: number;
  /** At least one red PR CI run after ready. */
  readonly redPullShare: number;
  /** Red runs after ready that the unsigned decision note fails, whatever else fails too. */
  readonly unsignedRedShare: number;
  /** Pull requests rebased or force-pushed after an approval. */
  readonly rebasedAfterApprovalShare: number;
}

/** One row of the rounds table: a cause of a new head. */
export interface RoundRow {
  readonly cause: HeadCause;
  readonly changes: number;
  readonly pullShare: number;
  readonly medianWait: number;
}

/** Merge-queue entries and waits. */
export interface QueueWaits {
  readonly queuedMoreThanOnceShare: number;
  /** Median minutes from the first to the last entry, of those queued more than once. */
  readonly medianLostToRequeues: number;
  readonly removalsByReason: Readonly<Record<string, number>>;
}

/** Everything the backtest prints for a range of days. */
export interface Measurements {
  readonly headline: Headline;
  readonly stages: Readonly<Record<StageName | "total", Distribution>>;
  readonly complete: number;
  readonly rounds: readonly RoundRow[];
  readonly redRuns: number;
  readonly redKinds: Readonly<Partial<Record<RedKind, number>>>;
  readonly queue: QueueWaits;
}

const share = (part: number, whole: number) => (whole === 0 ? 0 : part / whole);

function roundRows(changes: ReadonlyMap<number, readonly HeadChange[]>, pulls: number): RoundRow[] {
  const all = [...changes.values()].flat();
  const causes = [...new Set(all.map((change) => change.cause))];
  return causes
    .map((cause) => {
      const these = all.filter((change) => change.cause === cause);
      const affected = [...changes.values()].filter((list) =>
        list.some((change) => change.cause === cause),
      );
      return {
        cause,
        changes: these.length,
        pullShare: share(affected.length, pulls),
        medianWait: tenth(
          percentile(
            these.map((change) => change.waitMinutes),
            0.5,
          ) ?? 0,
        ),
      };
    })
    .sort((a, b) => b.changes - a.changes);
}

function queueWaits(pulls: readonly PullHistory[]): QueueWaits {
  const adds = pulls.map((pull) =>
    pull.queue.filter((event) => event.kind === "added").map((event) => event.at),
  );
  const again = adds.filter((times) => times.length > 1);
  const removalsByReason: Record<string, number> = {};
  for (const event of pulls.flatMap((pull) =>
    pull.queue.filter((each) => each.kind === "removed"),
  )) {
    const reason = event.reason ?? "UNKNOWN";
    removalsByReason[reason] = (removalsByReason[reason] ?? 0) + 1;
  }
  return {
    queuedMoreThanOnceShare: share(again.length, pulls.length),
    medianLostToRequeues: tenth(
      percentile(
        again.map((times) => minutesBetween(times[0] ?? "", times.at(-1) ?? "")),
        0.5,
      ) ?? 0,
    ),
    removalsByReason,
  };
}

/** The report's measurements over `pulls`. */
export function measure(pulls: readonly PullHistory[]): Measurements {
  const stages = pulls.map(pullStages);
  const changes = new Map(pulls.map((pull) => [pull.number, headChanges(pull)]));
  const red = pulls.flatMap((pull) =>
    pull.runs.filter((run) => run.conclusion === "failure" && run.createdAt >= pull.readyAt),
  );
  const redKinds: Partial<Record<RedKind, number>> = {};
  for (const kind of red.flatMap((run) => run.redKinds)) {
    redKinds[kind] = (redKinds[kind] ?? 0) + 1;
  }
  const firstHead = pulls.filter(
    (pull) =>
      pull.heads.length <= 1 && pull.queue.filter((event) => event.kind === "added").length === 1,
  );
  const of = (name: StageName | "total") =>
    distributionOf(stages.map((each) => (name === "total" ? each.total : each.stages[name])));
  return {
    headline: {
      pulls: pulls.length,
      medianReadyToMerged: of("total").median,
      medianRunsPerPull:
        percentile(
          pulls.map((pull) => pull.runs.length),
          0.5,
        ) ?? 0,
      meanHeadsPerPull: tenth(
        share(
          pulls.reduce((sum, pull) => sum + pull.heads.length, 0),
          pulls.length,
        ),
      ),
      firstHeadShare: share(firstHead.length, pulls.length),
      redPullShare: share(
        pulls.filter((pull) => red.some((run) => pull.runs.includes(run))).length,
        pulls.length,
      ),
      unsignedRedShare: share(
        red.filter((run) => run.redKinds.includes("unsigned-note")).length,
        red.length,
      ),
      rebasedAfterApprovalShare: share(
        [...changes.values()].filter((list) =>
          list.some((change) => change.cause === "rebase-after-approval"),
        ).length,
        pulls.length,
      ),
    },
    stages: Object.fromEntries(
      (["total", ...stageNames] as const).map((name) => [name, of(name)]),
    ) as Record<StageName | "total", Distribution>,
    complete: stages.filter((each) => each.complete).length,
    rounds: roundRows(changes, pulls.length),
    redRuns: red.length,
    redKinds,
    queue: queueWaits(pulls),
  };
}
