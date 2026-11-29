import { logLine, type PassContext } from "./context.ts";
import { fastTrackVerified, type GateRow } from "./gate.ts";

/**
 * The proactive rebase (ADR on HAL-17700, HAL-17708): once `main` moved
 * under an approved or ready pull request and it now conflicts, ask GitHub
 * to rebase its branch (`update-branch`) instead of waiting for the author's
 * next round. A pull request only behind `main` is left alone, as the queue
 * takes it as it is (`merge-control-behind-main`). A clean rebase keeps its
 * approval through the gate's carry-over when the diff is identical; a
 * refused one wakes the author from the job, with the files.
 */

/** Out of draft, on `main`, in this repository, not queued, and approved or with a green `ci-ok`. */
function eligible(row: GateRow): boolean {
  const { pull } = row;
  return (
    row.entry === undefined &&
    pull.base === "main" &&
    !pull.draft &&
    !row.foreign &&
    (row.approval?.ok === true || row.ci.state === "success")
  );
}

/** Fast-track first, then approved and green (bound for the queue), then the rest. */
function tier(context: PassContext, row: GateRow): number {
  if (fastTrackVerified(row.pull, context.settings)) {
    return 0;
  }
  return row.approval?.ok === true && row.ci.state === "success" ? 1 : 2;
}

/** The pull requests to rebase this pass, in the order they go, before the per-pass cap. */
export function rebaseOrder(context: PassContext, rows: readonly GateRow[]): GateRow[] {
  return rows
    .filter((row) => eligible(row) && row.pull.mergeable === "CONFLICTING")
    .filter((row) => context.state.noted[`rebase#${row.pull.number}`] !== row.pull.head)
    .sort((a, b) => tier(context, a) - tier(context, b) || a.pull.number - b.pull.number);
}

/**
 * Adds an `update-branch` for each pull request `rebaseOrder` picks, at most
 * `rebasesPerPass`, once per head: a refused rebase isn't asked again until
 * the author pushes.
 */
export function proactiveRebases(context: PassContext, rows: readonly GateRow[]): void {
  if (!context.settings.rebase) {
    return;
  }
  const order = rebaseOrder(context, rows);
  const picked = order.slice(0, context.settings.rebasesPerPass);
  for (const { pull } of picked) {
    context.state.noted[`rebase#${pull.number}`] = pull.head;
    context.actions.push({
      kind: "update-branch",
      number: pull.number,
      pullId: pull.id,
      branch: pull.branch,
      head: pull.head,
      why: "conflicts with main",
    });
    logLine(
      context,
      "rebase",
      `#${pull.number} on head ${pull.head.slice(0, 9)}: conflicts with main`,
    );
  }
  if (order.length > picked.length) {
    logLine(context, "rebase", `${order.length - picked.length} more wait for the next pass`);
  }
}
