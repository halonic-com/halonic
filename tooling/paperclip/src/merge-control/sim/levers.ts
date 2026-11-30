import { headChanges } from "./causes.ts";
import { minutesBetween, percentile } from "./day.ts";
import { type PullHistory, type PullRun, type RedKind, sameSha } from "./history.ts";
import { pullStages } from "./measure.ts";
import { type Cut, retime } from "./retime.ts";

/**
 * The CI time levers (HAL-21818, from the merge-time report on HAL-17891):
 * each rewrites the recorded pull requests as if the lever had been on, so
 * the backtest shows what it would have saved. A lever that hasn't been
 * measured yet says what it assumes; its number moves to `leverAssumptions`
 * once its task measures it.
 */

/** The numbers the levers assume until their tasks measure them. */
export const leverAssumptions = {
  /** A red run the guard fails ends this long after it starts with fail fast (checks guide: about 2 minutes instead of 14). */
  failFastMinutes: 2,
  /** The share of a green PR run's time that reusing the merge base's test results saves. */
  baseReuseShare: 0.3,
  /** The minutes Live cloud adds to a merge group's run. */
  liveCloudMinutes: 10,
  /** The jump rule of the recorded days: fast-track jumped with more than this many queued. */
  recordedJumpAhead: 3,
  /** Today's jump rule (HAL-17697): more than this many queued. */
  todayJumpAhead: 8,
} as const;

/** A lever's name, as `--levers` takes it. */
export type LeverName =
  | "fail-fast"
  | "base-reuse"
  | "live-cloud-off-gate"
  | "flake-reruns"
  | "jump-limits";

/** One CI time lever. */
export interface Lever {
  readonly name: LeverName;
  readonly title: string;
  readonly task: string;
  /** What it changes in the history, and the number it assumes. */
  readonly assumes: string;
  readonly apply: (pulls: readonly PullHistory[]) => PullHistory[];
}

const guardKinds: readonly RedKind[] = [
  "unsigned-note",
  "unknown-requirement",
  "malformed-requirement",
  "missing-note",
  "commit-author",
];

/** The PR runs that completed after "ready". */
function runsAfterReady(pull: PullHistory): (PullRun & { readonly completedAt: string })[] {
  return pull.runs.filter(
    (run): run is PullRun & { readonly completedAt: string } =>
      run.completedAt !== null && run.createdAt >= pull.readyAt,
  );
}

/** A cut of a run's last minutes, so it takes `keep` of its own minutes. */
function shortened(
  run: { readonly createdAt: string; readonly completedAt: string },
  keep: (took: number) => number,
): Cut {
  const took = minutesBetween(run.createdAt, run.completedAt);
  return { at: run.completedAt, minutes: Math.max(0, took - keep(took)) };
}

const failFast: Lever = {
  name: "fail-fast",
  title: "Fail fast on PRs",
  task: "HAL-17684",
  assumes: `a red run that only the guard fails ends ${leverAssumptions.failFastMinutes} min after it starts`,
  apply: (pulls) =>
    pulls.map((pull) =>
      retime(
        pull,
        runsAfterReady(pull)
          .filter(
            (run) =>
              run.conclusion === "failure" &&
              run.redKinds.length > 0 &&
              run.redKinds.every((kind) => guardKinds.includes(kind)),
          )
          .map((run) => shortened(run, (took) => Math.min(took, leverAssumptions.failFastMinutes))),
      ),
    ),
};

const baseReuse: Lever = {
  name: "base-reuse",
  title: "Reuse the merge base's test results",
  task: "HAL-17657",
  assumes: `a green PR run takes ${Math.round(leverAssumptions.baseReuseShare * 100)}% less time`,
  apply: (pulls) =>
    pulls.map((pull) =>
      retime(
        pull,
        runsAfterReady(pull)
          .filter((run) => run.conclusion === "success")
          .map((run) => shortened(run, (took) => took * (1 - leverAssumptions.baseReuseShare))),
      ),
    ),
};

/** When `pull` last entered the queue before it merged. */
function lastQueued(pull: PullHistory): string | undefined {
  return pull.queue.filter((event) => event.kind === "added" && event.at <= pull.mergedAt).at(-1)
    ?.at;
}

const liveCloudOffGate: Lever = {
  name: "live-cloud-off-gate",
  title: "Live cloud off the merge gate",
  task: "HAL-17664",
  assumes: `queued → merged is ${leverAssumptions.liveCloudMinutes} min shorter, never below zero`,
  apply: (pulls) =>
    pulls.map((pull) => {
      const queued = lastQueued(pull);
      if (queued === undefined) {
        return pull;
      }
      const minutes = Math.min(
        leverAssumptions.liveCloudMinutes,
        minutesBetween(queued, pull.mergedAt),
      );
      return retime(pull, [{ at: pull.mergedAt, minutes }]);
    }),
};

/**
 * `pull` as if CI had rerun each known flake by itself: a red run that only
 * failed in jobs no cause names (`other`), followed by a force-push, is a
 * rerun of the same head that starts when the red run ends. The pushed head
 * takes the red head's place, so the round disappears.
 */
function withoutFlakeRounds(pull: PullHistory): PullHistory {
  const flakes = headChanges(pull).filter(
    (change) =>
      change.cause === "force-push-after-red" &&
      change.redKinds.length > 0 &&
      change.redKinds.every((kind) => kind === "other"),
  );
  let { heads, runs, approvals } = pull;
  const cuts: Cut[] = [];
  for (const flake of flakes) {
    const index = heads.findIndex((head) => sameSha(head.sha, flake.head));
    const previous = heads[index - 1];
    const head = heads[index];
    if (previous === undefined || head === undefined) {
      continue;
    }
    const redEnd = runs
      .filter(
        (run) =>
          sameSha(run.head, previous.sha) && run.completedAt !== null && run.completedAt <= head.at,
      )
      .map((run) => run.completedAt ?? "")
      .sort()
      .at(-1);
    heads = [
      ...heads.slice(0, index - 1),
      { ...head, at: previous.at, forced: previous.forced },
      ...heads.slice(index + 1),
    ];
    runs = runs.map((run) => (sameSha(run.head, previous.sha) ? { ...run, head: head.sha } : run));
    approvals = approvals.map((each) =>
      sameSha(each.head, previous.sha) ? { ...each, head: head.sha } : each,
    );
    if (redEnd !== undefined) {
      cuts.push({ at: head.at, minutes: minutesBetween(redEnd, head.at) });
    }
  }
  return retime({ ...pull, heads, runs, approvals }, cuts);
}

const flakeReruns: Lever = {
  name: "flake-reruns",
  title: "Known-flake reruns",
  task: "HAL-17685",
  assumes:
    "a red run that failed only in jobs no cause names, followed by a force-push, is a flake CI reruns at once",
  apply: (pulls) => pulls.map(withoutFlakeRounds),
};

/** Whether `pull` sat in the queue at `at`: entered, not removed since, not merged yet. */
function queuedAt(pull: PullHistory, at: string): string | undefined {
  const entered = pull.queue.filter((event) => event.kind === "added" && event.at <= at).at(-1)?.at;
  if (entered === undefined || pull.mergedAt <= at) {
    return undefined;
  }
  const removed = pull.queue.some(
    (event) => event.kind === "removed" && event.at > entered && event.at <= at,
  );
  return removed ? undefined : entered;
}

/**
 * Today's jump rule on the recorded days: a fast-track entry that jumped
 * under the recorded rule but wouldn't today, because too few were queued
 * or another fast-track pull request was among them (`fill.ts`), doesn't
 * cancel the groups of those queued, who lose up to one group's run less,
 * and waits one group's run longer itself. A group's run is the lower
 * quartile of queued → merged, over the pull requests that were queued.
 */
function withTodaysJumps(pulls: readonly PullHistory[]): PullHistory[] {
  const groupRun =
    percentile(
      pulls
        .filter((pull) => lastQueued(pull) !== undefined)
        .map((pull) => pullStages(pull).stages.queuedToMerged),
      0.25,
    ) ?? 0;
  const cuts = new Map<number, Cut[]>();
  const add = (pull: PullHistory, cut: Cut) =>
    cuts.set(pull.number, [...(cuts.get(pull.number) ?? []), cut]);
  for (const jumper of pulls.filter((pull) => pull.fastTrack)) {
    for (const entry of jumper.queue.filter((event) => event.kind === "added")) {
      const ahead = pulls.flatMap((pull) => {
        const entered = pull === jumper ? undefined : queuedAt(pull, entry.at);
        return entered === undefined ? [] : [{ pull, entered }];
      });
      const jumpedThen = ahead.length > leverAssumptions.recordedJumpAhead;
      const jumpsToday =
        ahead.length > leverAssumptions.todayJumpAhead && !ahead.some(({ pull }) => pull.fastTrack);
      if (!jumpedThen || jumpsToday) {
        continue;
      }
      for (const { pull, entered } of ahead) {
        add(pull, {
          at: pull.mergedAt,
          minutes: Math.min(groupRun, minutesBetween(entered, entry.at)),
        });
      }
      add(jumper, { at: jumper.mergedAt, minutes: -groupRun });
    }
  }
  return pulls.map((pull) => retime(pull, cuts.get(pull.number) ?? []));
}

const jumpLimits: Lever = {
  name: "jump-limits",
  title: `Jump limits (jump >${leverAssumptions.todayJumpAhead} instead of >${leverAssumptions.recordedJumpAhead})`,
  task: "HAL-17697",
  assumes: `a fast-track entry with ${leverAssumptions.recordedJumpAhead + 1}–${leverAssumptions.todayJumpAhead} queued, or with another fast-track one queued, doesn't jump: those queued lose no group run, it waits one group run longer`,
  apply: withTodaysJumps,
};

/** Every lever, in the order the report prints them. */
export const levers: readonly Lever[] = [
  failFast,
  baseReuse,
  liveCloudOffGate,
  flakeReruns,
  jumpLimits,
];

/** The levers `--levers` names, comma-separated, or `all`; throws on a name it doesn't know. */
export function leversNamed(list: string): Lever[] {
  if (list.trim() === "all") {
    return [...levers];
  }
  return list
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "")
    .map((name) => {
      const lever = levers.find((each) => each.name === name);
      if (lever === undefined) {
        throw new Error(
          `unknown lever "${name}"; the levers are ${levers.map((each) => each.name).join(", ")} or all.`,
        );
      }
      return lever;
    });
}
