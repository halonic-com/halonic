import { type HeadFact, type PullHistory, type PullRun, type RedKind, sameSha } from "./history.ts";

/**
 * The cause classifier (HAL-17910): why a PR CI run went red, read from its
 * failed jobs' names and error annotations, and why a pull request got a
 * new head after "ready", in the merge-time report's categories (HAL-17891,
 * "Rounds").
 */

/** A failed job of a run, with the titles and messages of its `failure` annotations. */
export interface FailedJobText {
  readonly name: string;
  readonly annotations: readonly { readonly title: string; readonly message: string }[];
}

/** The guard's own words, first match wins; checked against each annotation's title and message. */
const annotationKinds: readonly (readonly [RedKind, RegExp])[] = [
  ["unsigned-note", /no signature line|ask the approver to sign|note (?:isn't|is not) signed/i],
  ["unknown-requirement", /verifies\(.*(?:doesn't exist|does not exist|retired|unknown)/i],
  ["unknown-requirement", /(?:no|unknown) requirement .*verifies/i],
  [
    "malformed-requirement",
    /\bEARS\b|requirement sentence|malformed requirement file|requirement file .*(?:malformed|missing)/i,
  ],
  ["missing-note", /no decision note|needs? a decision note|without a decision note/i],
  ["commit-author", /halonic-dev|commit author|authored (?:as|by)/i],
];

/** Jobs that fail on their own: a build shard, a test suite or the browser tests. */
const buildJob =
  /^(?:Typecheck, lint, test, build|e2e|Merge base's tests|Scaffold|Empty package|Sandbox|Windows|Tauri|Android)/i;

/** The runner's own closing lines, which say nothing about the cause. */
const noise = /^(?:Process completed with exit code|\d+ required job\(s\) failed)/i;

function jobKinds(job: FailedJobText): RedKind[] {
  const kinds = new Set<RedKind>();
  for (const { title, message } of job.annotations) {
    const text = `${title}\n${message}`;
    if (noise.test(message)) {
      continue;
    }
    const kind = annotationKinds.find(([, pattern]) => pattern.test(text))?.[0];
    if (kind !== undefined) {
      kinds.add(kind);
    }
  }
  if (kinds.size === 0) {
    kinds.add(buildJob.test(job.name) ? "build" : "other");
  }
  return [...kinds];
}

/** Why a run went red: every kind its failed jobs show, `ci-ok` left out; `other` when nothing says. */
export function redKinds(failedJobs: readonly FailedJobText[]): RedKind[] {
  const kinds = new Set(
    failedJobs.filter((job) => !job.name.startsWith("ci-ok")).flatMap(jobKinds),
  );
  return kinds.size === 0 ? ["other"] : [...kinds];
}

/** Why a pull request got a new head after "ready" (the report's "Rounds" table). */
export type HeadCause =
  | "queue-conflict"
  | "queue-failed-group"
  | "queue-removed"
  | "rebase-after-approval"
  | "commit-after-approval"
  | "change-request"
  | "force-push-after-red"
  | "commit-after-red"
  | "commit-while-running"
  | "rebase-before-approval"
  | "commit-other";

/** One new head after "ready": its cause, the red kinds when a red run caused it, and the wait since the previous head. */
export interface HeadChange {
  readonly head: string;
  readonly at: string;
  readonly cause: HeadCause;
  readonly redKinds: readonly RedKind[];
  readonly waitMinutes: number;
}

const between = (at: string, from: string, to: string) => at > from && at <= to;

/** The newest run on `head` that completed by `at`. */
function lastCompleted(runs: readonly PullRun[], head: string, at: string): PullRun | undefined {
  return runs
    .filter((run) => sameSha(run.head, head) && run.completedAt !== null && run.completedAt <= at)
    .sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""))
    .at(-1);
}

function queueCause(pull: PullHistory, from: string, to: string): HeadCause | null {
  const removal = pull.queue
    .filter((event) => event.kind === "removed" && between(event.at, from, to))
    .at(-1);
  if (removal === undefined) {
    return null;
  }
  if (removal.reason?.includes("CONFLICT")) {
    return "queue-conflict";
  }
  return removal.reason === "FAILED_CHECKS" ? "queue-failed-group" : "queue-removed";
}

/**
 * The cause of each head after "ready", in this order: a queue removal
 * since the previous head, an approval of the previous head, a change
 * request, a red run on the previous head, a run still going, otherwise
 * a plain rebase or commit.
 */
export function headChanges(pull: PullHistory): HeadChange[] {
  return pull.heads.flatMap((head, index) => {
    const previous = pull.heads[index - 1];
    if (previous === undefined || head.at <= pull.readyAt) {
      return [];
    }
    const since = [previous.at, pull.readyAt].sort().at(-1) ?? pull.readyAt;
    const { cause, redKinds } = causeOf(pull, previous.sha, head, since);
    const waitMinutes = (Date.parse(head.at) - Date.parse(since)) / 60_000;
    return [{ head: head.sha, at: head.at, cause, redKinds, waitMinutes }];
  });
}

/** Why `head` replaced `previous`, looking at what happened since `since`. */
function causeOf(
  pull: PullHistory,
  previous: string,
  head: HeadFact,
  since: string,
): { cause: HeadCause; redKinds: readonly RedKind[] } {
  const removed = queueCause(pull, since, head.at);
  if (removed !== null) {
    return { cause: removed, redKinds: [] };
  }
  if (pull.approvals.some((each) => sameSha(each.head, previous) && each.at <= head.at)) {
    return { cause: head.forced ? "rebase-after-approval" : "commit-after-approval", redKinds: [] };
  }
  if (pull.changeRequests.some((at) => between(at, since, head.at))) {
    return { cause: "change-request", redKinds: [] };
  }
  const red = lastCompleted(pull.runs, previous, head.at);
  if (red?.conclusion === "failure") {
    return {
      cause: head.forced ? "force-push-after-red" : "commit-after-red",
      redKinds: red.redKinds,
    };
  }
  const running = pull.runs.some(
    (run) =>
      sameSha(run.head, previous) &&
      run.createdAt < head.at &&
      (run.completedAt === null || run.completedAt > head.at),
  );
  if (running) {
    return { cause: "commit-while-running", redKinds: [] };
  }
  return { cause: head.forced ? "rebase-before-approval" : "commit-other", redKinds: [] };
}
