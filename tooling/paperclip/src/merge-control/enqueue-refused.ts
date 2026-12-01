import type { ActResult } from "./act.ts";
import type { GatePull, MergeSnapshot } from "./snapshot.ts";
import type { LogLine, MergeAction, MergeState, RefusedEnqueue } from "./state.ts";

/**
 * Enqueues GitHub refused while the gate passed them (HAL-18029, from the
 * live Merger's sweep of 25 Nov): before, a refusal reached only the run log,
 * and 13 pull requests lost 3 minutes to 4.7 hours unseen. A refusal is "the
 * gate disagrees with GitHub": the pass line names it in `enqueueFailed`,
 * the pass summary counts it, it alerts once per head, and the pull request
 * isn't enqueued again on that head until its checks, read anew each pass,
 * change. Only GitHub's verdict on the pull request counts as a refusal: a
 * GraphQL 200 with errors, or a 422. A write that never got an answer (a
 * timeout), a 5xx or a rate limit (403, 429) isn't one: the next pass simply
 * tries again, so a ready pull request isn't parked until its next push.
 */

/** One refused enqueue of this pass. */
export interface Refusal {
  readonly number: number;
  readonly head: string;
  /** `ci-ok expected`, `Guard notes failed`, or the first 60 characters of GitHub's reason. */
  readonly why: string;
}

/** GitHub's refusal in a write client error, "… answered 200: <reason>.", with its reason. */
const answered = /answered (?:200|422)(?:: (.*?))?\.?$/s;

/** The short reason for the pass line, from the write client's error. */
export function refusalReason(error: string): string {
  const reason = answered.exec(error)?.[1] ?? error;
  if (/ci-ok\b.*\bexpected/i.test(reason)) {
    return "ci-ok expected";
  }
  if (/Guard notes/i.test(reason)) {
    return "Guard notes failed";
  }
  return reason.slice(0, 60);
}

/**
 * The enqueues of this pass GitHub answered with a refusal, in action order.
 * A result GitHub's limit stopped is never one, whatever its text says: it is
 * tried again next pass.
 */
export function refusedEnqueues(
  actions: readonly MergeAction[],
  results: readonly ActResult[],
): Refusal[] {
  return actions.flatMap((action, index) => {
    const result = results[index];
    const error =
      result?.outcome === "failed" && result.limit === undefined ? result.error : undefined;
    if (action.kind !== "enqueue" || error === undefined || !answered.test(error)) {
      return [];
    }
    return [{ number: action.number, head: action.head, why: refusalReason(error) }];
  });
}

/** What a pull request's checks look like, to see on a later pass whether they changed. */
export function checksSeen(pull: Pick<GatePull, "checks">): string {
  return pull.checks
    .map((check) =>
      [check.workflow, check.name, check.status, check.conclusion, check.runCreatedAt].join(":"),
    )
    .sort()
    .join("|");
}

/**
 * The state with this pass's refusals kept, and the refusals that alert: a
 * pull request already refused on the same head doesn't alert again.
 */
export function keepRefusals(
  state: MergeState,
  refusals: readonly Refusal[],
  snapshot: MergeSnapshot,
  now: Date,
): { readonly state: MergeState; readonly alerts: readonly Refusal[] } {
  const kept: Record<string, RefusedEnqueue> = { ...state.refusedEnqueues };
  const alerts: Refusal[] = [];
  for (const refusal of refusals) {
    const key = String(refusal.number);
    const pull = snapshot.pulls.find((each) => each.number === refusal.number);
    if (kept[key]?.head !== refusal.head) {
      alerts.push(refusal);
    }
    kept[key] = {
      head: refusal.head,
      at: now.toISOString(),
      why: refusal.why,
      checks: pull === undefined ? "" : checksSeen(pull),
    };
  }
  return { state: { ...state, refusedEnqueues: kept }, alerts };
}

/** The pass line's field: `enqueueFailed=#5837(ci-ok expected),#5849(Guard notes failed)`. */
export function enqueueFailedField(refusals: readonly Refusal[]): string {
  return `enqueueFailed=${refusals.map((each) => `#${each.number}(${each.why})`).join(",") || "-"}`;
}

/**
 * The pass's log with the refused pull requests taken out of `added=` and
 * `enqueueFailed` put after it; unchanged when nothing was refused.
 */
export function withRefusals(log: readonly LogLine[], refusals: readonly Refusal[]): LogLine[] {
  if (refusals.length === 0) {
    return [...log];
  }
  const refused = new Set(refusals.map((each) => `#${each.number}`));
  return log.map((line) => {
    if (line.rule !== "pass") {
      return line;
    }
    const text = line.text.replace(/\badded=(\S*)/, (_all, list: string) => {
      const added = list.split(",").filter((each) => each !== "-" && !refused.has(each));
      return `added=${added.join(",") || "-"} ${enqueueFailedField(refusals)}`;
    });
    return { ...line, text };
  });
}

/** The pass summary's part for refusals, empty when there were none. */
export function refusalSummary(refusals: readonly Refusal[]): string {
  return refusals.length === 0
    ? ""
    : `; enqueues GitHub refused: ${refusals.length} (${refusals.map((each) => `#${each.number}`).join(",")})`;
}

/** The alert for a refusal on a new head: the gate passed what GitHub refused. */
export function refusalAlert(refusal: Refusal): string {
  return `gate disagrees with GitHub: it refused to enqueue #${refusal.number} on head ${refusal.head.slice(0, 7)} (${refusal.why}); its checks are read again next pass and it isn't enqueued again on this head until they change`;
}
