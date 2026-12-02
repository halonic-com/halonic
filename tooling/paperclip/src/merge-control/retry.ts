import type { ActResult } from "./act.ts";
import type { MergeAction, MergeState } from "./state.ts";

/**
 * Keeps only what was sent (HAL-17706 review): `decide` records a rerun,
 * comment or dequeue in the state as if it went out, so the next pass
 * doesn't repeat it. When its write failed, the entries it set go back to
 * the state before the pass, and the next pass decides it again.
 */

type Entries<V> = Readonly<Record<string, V>>;

/** `decided` with `key` set back to its value in `before`, or removed. */
function restore<V>(before: Entries<V>, decided: Entries<V>, key: string): Entries<V> {
  const { [key]: _dropped, ...rest } = decided;
  const was = before[key];
  return was === undefined ? rest : { ...rest, [key]: was };
}

/** `decided` with every entry for `runId` set back to its value in `before`. */
function restoreRun(
  before: MergeState["reran"],
  decided: MergeState["reran"],
  runId: number,
): MergeState["reran"] {
  return Object.keys(decided)
    .filter((key) => decided[key]?.run === runId && decided[key] !== before[key])
    .reduce((entries, key) => restore(before, entries, key), decided);
}

type ReopenAction = Extract<MergeAction, { kind: "reopen" }>;

/**
 * A failed reopen. Once its close went out the pull request is closed and
 * leaves the snapshot, so it is kept as due (Julian's #7460 review), and a
 * due reopen that failed again stays due; one that failed before its close
 * is decided again. A due reopen GitHub refused itself, as when the branch is
 * gone, isn't kept: sending it every pass can't help (Julian's #7525 review).
 * A first reopen GitHub refused is still kept due once, so the next pass
 * tries it a last time.
 */
function undoReopen(
  before: MergeState,
  state: MergeState,
  action: ReopenAction,
  result: ActResult,
): MergeState {
  const key = String(action.number);
  if (!action.closed && !(result.sent ?? []).includes("close")) {
    return {
      ...state,
      labelNoopReopened: restore(before.labelNoopReopened, state.labelNoopReopened, key),
    };
  }
  if (action.closed) {
    return result.lasting === true
      ? state
      : { ...state, reopenDue: restore(before.reopenDue, state.reopenDue, key) };
  }
  // The pass records the close's time; a missing one counts as expired (`reopensDue`).
  const closedAt = state.labelNoopReopened[key]?.find((each) => each.head === action.head)?.at;
  const due = { pullId: action.pullId, head: action.head, at: closedAt ?? "" };
  return { ...state, reopenDue: { ...state.reopenDue, [key]: due } };
}

/** The state with the entries one failed action set put back. */
function undo(
  before: MergeState,
  state: MergeState,
  action: MergeAction,
  result: ActResult,
): MergeState {
  switch (action.kind) {
    case "comment":
    case "add-label":
      // The action's key is `<kind>#<number>@<head>`; the state's is the part before `@`.
      return {
        ...state,
        noted: restore(before.noted, state.noted, action.key.split("@")[0] ?? ""),
      };
    case "rerun":
      return { ...state, reran: restoreRun(before.reran, state.reran, action.runId) };
    case "rerun-failed-jobs":
      return {
        ...state,
        reranFlake: restoreRun(before.reranFlake, state.reranFlake, action.runId),
      };
    case "dequeue":
      // The cooldown stays: it counts only once the entry is out, and the
      // dequeue may have gone out with only its comment failing.
      return {
        ...state,
        unmergeableSince: restore(
          before.unmergeableSince,
          state.unmergeableSince,
          String(action.number),
        ),
      };
    case "enqueue":
      return { ...state, lastQueue: state.lastQueue.filter((number) => number !== action.number) };
    case "reopen":
      return undoReopen(before, state, action, result);
    case "cancel-run":
    case "update-branch":
    case "wake":
      return state;
  }
}

/**
 * One log line per due reopen `keepSent` drops because GitHub refused it
 * itself, so the log shows merge control left that pull request closed.
 */
export function droppedReopens(
  actions: readonly MergeAction[],
  results: readonly ActResult[],
): string[] {
  return actions.flatMap((action, index) => {
    const result = results[index];
    const dropped =
      action.kind === "reopen" &&
      action.closed &&
      result?.outcome === "failed" &&
      result.lasting === true;
    return dropped ? [`REOPEN_DUE_DROPPED #${action.number}: GitHub refused the reopen`] : [];
  });
}

/**
 * The state to save after `act`: `decided`, with each action whose write
 * failed undone against `before`, and each due reopen shadow mode didn't
 * send kept due. `results` are `act`'s, one per action in the same order.
 */
export function keepSent(
  before: MergeState,
  decided: MergeState,
  actions: readonly MergeAction[],
  results: readonly ActResult[],
): MergeState {
  return actions.reduce((state, action, index) => {
    const result = results[index];
    if (result?.outcome === "failed") {
      return undo(before, state, action, result);
    }
    if (result?.outcome === "shadow" && action.kind === "reopen" && action.closed) {
      const key = String(action.number);
      return { ...state, reopenDue: restore(before.reopenDue, state.reopenDue, key) };
    }
    return state;
  }, decided);
}
