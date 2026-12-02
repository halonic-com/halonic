import type { PluginLogger } from "@paperclipai/plugin-sdk";
import type { MonitorCounts } from "../pr-watcher/monitors.ts";
import { longestWaitingLine } from "../pr-watcher/review-wait.ts";
import type { TickSummary } from "../pr-watcher/watch.ts";
import type { GitHubTokenKind } from "../snapshot/shape.ts";
import { type MetricsApi, writeMetrics } from "./metrics.ts";

/** The part of the plugin context a pass's record uses. */
export interface WatcherRecordApi extends MetricsApi {
  readonly logger: Pick<PluginLogger, "info" | "error">;
}

/** The pass's GitHub calls, by the step that made them, and the token they went out on (HAL-17933). */
export interface CallCounts {
  readonly token: GitHubTokenKind;
  readonly snapshot: number;
  /** The watcher's own reads beyond the snapshot: merge commits' checks, base runs, routes, rebases. */
  readonly watcher: number;
  readonly thinSpec: number;
}

/** What one pass for one company counted. */
export interface PassCounts {
  readonly summary: TickSummary;
  readonly monitors: MonitorCounts;
  readonly calls: CallCounts;
  readonly durationMs: number;
}

/** `42 GitHub calls on the shared token (snapshot 20, watcher 21, thin-spec 1)`. */
export function callsText(calls: CallCounts): string {
  const total = calls.snapshot + calls.watcher + calls.thinSpec;
  const token = calls.token === "app" ? "the GitHub App's token" : "the shared token";
  return `${total} GitHub calls on ${token} (snapshot ${calls.snapshot}, watcher ${calls.watcher}, thin-spec ${calls.thinSpec})`;
}

/**
 * Logs a pass and saves its metrics. In a dry run `done` and `woken` count
 * what it would have done. A metric that doesn't save is logged, not thrown.
 */
export async function recordPass(
  ctx: WatcherRecordApi,
  companyId: string,
  dryRun: boolean,
  { summary, monitors, calls, durationMs }: PassCounts,
): Promise<void> {
  const failure = await writeMetrics(
    ctx,
    {
      "pr_watcher.tasks_with_pr": summary.checked,
      "pr_watcher.done": summary.done,
      "pr_watcher.woken": summary.woken,
      "pr_watcher.failed": summary.failed.length,
      "pr_watcher.handed_off": summary.handedOff,
      "pr_watcher.warned_after_approval": summary.warned,
      "pr_watcher.review_waits": summary.reviewWaits,
      "pr_watcher.review_priority_raised": summary.priorityRaised,
      "pr_watcher.review_rerouted": summary.rerouted,
      "pr_watcher.review_both_limited": summary.bothLimited,
      "pr_watcher.handed_back": summary.handedBack,
      "pr_watcher.github_requests": calls.snapshot + calls.watcher + calls.thinSpec,
      "pr_watcher.github_requests_snapshot": calls.snapshot,
      "pr_watcher.duration_ms": durationMs,
      "monitors.set": monitors.set,
      "monitors.fired": monitors.fired,
      "monitors.set_on_pr_tasks": monitors.setOnPrTasks,
      "monitors.fired_on_pr_tasks": monitors.firedOnPrTasks,
      "monitors.postponed": summary.postponed,
      "monitors.postpone_refused": summary.postponeRefused,
      "monitors.deduped": summary.dedupedWake + summary.dedupedUnchanged,
      "monitors.deduped_wake": summary.dedupedWake,
      "monitors.deduped_unchanged": summary.dedupedUnchanged,
    },
    { companyId, dryRun: String(dryRun) },
  );
  if (failure !== undefined) {
    ctx.logger.error(`PR watcher: couldn't save its metrics: ${failure.message}`, { companyId });
  }
  ctx.logger.info(
    `PR watcher: ${summary.checked} tasks with a pull request, ${summary.done} done, ${summary.woken} woken, ${summary.handedOff} handed to review, ${summary.handedBack} given back to their author, ${summary.warned} warned after approval, ${summary.reviewWaits} waiting for review over 1 h, ${summary.priorityRaised} raised to high, ${summary.rerouted} moved off a limited reviewer, ${summary.bothLimited} with both reviewers limited, ${summary.failed.length} failed, ${callsText(calls)}, ${monitors.firedOnPrTasks} monitors fired on those tasks, ${summary.postponed} moved later, ${summary.dedupedWake + summary.dedupedUnchanged} short checks deduped${dryRun ? " (dry run)" : ""}.`,
    { companyId },
  );
  // The top 5, so Chief's team check can list the longest review waits (HAL-17920).
  const longest = longestWaitingLine(summary.longestWaits);
  if (longest !== undefined) {
    ctx.logger.info(longest, { companyId });
  }
}
