/**
 * A merged pull request's life from "ready for review" to merged, as the
 * merge-time report (HAL-17891) measures it: its heads, its PR CI runs, the
 * signed approvals, change requests and merge-queue entries. The GitHub
 * importer (`import-github.ts`) builds these for a range of days; the
 * stages and headline numbers (`measure.ts`) and the cause of each new head
 * (`causes.ts`) come from them. No comment or review text is kept.
 */

/** Why a PR CI run went red, from its failed jobs and their error annotations. */
export type RedKind =
  /** The decision note has no signature line yet: the approver signs later. */
  | "unsigned-note"
  /** A `verifies("…")` names a requirement that doesn't exist or is retired. */
  | "unknown-requirement"
  /** A requirement file doesn't have the expected shape (EARS). */
  | "malformed-requirement"
  /** A requirement or golden file changed with no decision note. */
  | "missing-note"
  /** A commit isn't authored as `halonic-dev`. */
  | "commit-author"
  /** Typecheck, lint, test or build. */
  | "build"
  /** Any other failed job. */
  | "other";

/** One head the pull request had. */
export interface HeadFact {
  readonly sha: string;
  /** When it was pushed: its first CI run, its force-push event or its commit time, whichever is first. */
  readonly at: string;
  /** It replaced the previous head by a force-push (a rebase or a rewrite), not by a new commit on top. */
  readonly forced: boolean;
}

/** One `CI` run of the `pull_request` event. */
export interface PullRun {
  readonly head: string;
  readonly createdAt: string;
  /** When it completed; null while it ran. */
  readonly completedAt: string | null;
  /** Lower case, such as `success`, `failure` or `cancelled`; null while it ran. */
  readonly conclusion: string | null;
  /** Why it went red; empty unless it failed. */
  readonly redKinds: readonly RedKind[];
}

/** One merge-queue event. */
export interface QueueEvent {
  readonly at: string;
  readonly kind: "added" | "removed";
  /** GitHub's reason for a removal in upper case, such as `MERGE_CONFLICT`; null for an add or when GitHub gives none. */
  readonly reason: string | null;
}

/** One merged pull request, from its first head to the merge. */
export interface PullHistory {
  readonly number: number;
  readonly fastTrack: boolean;
  readonly createdAt: string;
  /** The first "ready for review", or its opening when it was never a draft. */
  readonly readyAt: string;
  readonly mergedAt: string;
  /** In push order; the last one is the head that merged. */
  readonly heads: readonly HeadFact[];
  readonly runs: readonly PullRun[];
  /** Signed approvals (`<Name>: approved on head <sha>`) and the head they name. */
  readonly approvals: readonly { readonly at: string; readonly head: string }[];
  /** Change requests, in a review or a comment. */
  readonly changeRequests: readonly string[];
  readonly queue: readonly QueueEvent[];
}

/** The pull requests of a range of days. */
export interface HistoryFile {
  readonly version: 1;
  readonly from: string;
  readonly to: string;
  readonly pulls: readonly PullHistory[];
}

/** Whether a full or short sha names the same commit. */
export function sameSha(a: string, b: string): boolean {
  const length = Math.min(a.length, b.length);
  return length >= 7 && a.slice(0, length) === b.slice(0, length);
}
