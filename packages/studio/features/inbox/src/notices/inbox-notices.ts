import type { MonthBudgetNotice, RunBudgetNotice } from "./budget-notices.ts";
import type { FailedRunNotice } from "./failed-run-notices.ts";

/**
 * The notice that says the sandbox is ready again, after a check passed and its Inbox row has
 * been seen as Fixed (requirement `inbox.sandbox-row`). It has no run to open and keeps its ×. It
 * lives in memory only: it is gone on the next load.
 */
export interface SandboxFixedNotice {
  readonly kind: "sandbox-fixed";
  /**
   * `sandbox-fixed:<time>`, holding nothing but the time of the passing check; for an agent's
   * on-hold row, `sandbox-fixed:on-hold:<hub>/<agent id>:<time>`.
   */
  readonly key: string;
  /** ISO time the check passed, or the agent's row was seen as Fixed. */
  readonly at: string;
  /** The sentence the row shows. */
  readonly title: string;
}

/**
 * A token in the workspace's `tokens.yaml` due for a notice or a review, or the file refused, as
 * the daily tokens check reported it (requirement `studio.inbox-token-notices`). It has no run to
 * open and keeps its ×.
 */
export interface TokenNotice {
  readonly kind: "token-due";
  /** `token-due:<token name>:<due date>`, or `token-due:refused:<day>`. Holds no secret. */
  readonly key: string;
  /** ISO time of the check's day. */
  readonly at: string;
  /** The sentence the row shows. */
  readonly title: string;
}

/** A row of the Inbox's Notices. */
export type InboxNotice =
  | FailedRunNotice
  | SandboxFixedNotice
  | RunBudgetNotice
  | MonthBudgetNotice
  | TokenNotice;

/**
 * The notices the Inbox shows under Needs you. The app provides them for each open workspace: it
 * reads the run summaries, makes the notices ({@link failedRunNotices}) and keeps your dismissals
 * on this device, as the notice's key and nothing else.
 */
export interface InboxNotices {
  /** The notices to show now, newest first, without the dismissed ones. Rejects with the reason it couldn't read them. */
  list(): Promise<readonly InboxNotice[]>;
  /** Calls `listener` whenever the notices may have changed. Returns a function that stops the calls. */
  subscribe(listener: () => void): () => void;
  /** Hides the notice with this key, and calls the listeners. */
  dismiss(key: string): void;
}
