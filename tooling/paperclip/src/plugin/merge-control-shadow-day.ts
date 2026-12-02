import type { PluginAgentsClient, PluginIssuesClient, PluginLogger } from "@paperclipai/plugin-sdk";
import {
  emptyShadowDay,
  nextShadowDay,
  type ShadowDay,
  shadowDiff,
  shadowDiffText,
} from "../merge-control/shadow.ts";
import { checkCopies } from "../merge-control/shadow-copies.ts";
import type { PassView } from "../merge-control/shadow-reasons.ts";
import type { MergeSnapshot } from "../merge-control/snapshot.ts";
import { paperclipCopies } from "../verdicts/approval-copies.ts";
import type { SentLog } from "./merge-control-sent.ts";

/**
 * Shadow mode's day of the `merge-control` job: the daily diff post and the
 * Paperclip copy checks, split from `merge-control-job.ts`.
 */

/** The part of the plugin context the shadow day uses. */
export interface ShadowDayApi {
  readonly issues: Pick<PluginIssuesClient, "createComment" | "listComments" | "get">;
  readonly agents: Pick<PluginAgentsClient, "list">;
  readonly logger: Pick<PluginLogger, "info" | "error">;
}

/**
 * On the first pass of a new UTC day, posts the last day's diff and starts
 * a new one with the pull requests' tracks kept. Returns undefined when the
 * post failed, so the next pass tries again with the old day kept. The post
 * goes out once per day, even when a restart lost the pass's state.
 */
export async function shadowDay(
  ctx: ShadowDayApi,
  companyId: string,
  diffTask: string,
  sent: SentLog,
  day: ShadowDay | null,
  now: Date,
): Promise<ShadowDay | undefined> {
  const today = emptyShadowDay(now);
  if (day === null || day.day === today.day) {
    return day ?? today;
  }
  const text = shadowDiffText(shadowDiff(day));
  if (diffTask === "") {
    ctx.logger.info(text, { companyId });
    return nextShadowDay(day, now);
  }
  try {
    await sent.comment(`shadow-diff:${day.day}`, diffTask, async (marker) => {
      await ctx.issues.createComment(diffTask, `${text}\n\n${marker}`, companyId);
    });
    return nextShadowDay(day, now);
  } catch (error) {
    ctx.logger.error(`Merge control: couldn't post the shadow diff: ${(error as Error).message}`, {
      companyId,
    });
    return undefined;
  }
}

/**
 * The day with this pass's checks of the rule "needs a Paperclip copy with a
 * full-SHA match" (HAL-19324). A failed read is logged and the day kept as it
 * was, so the next pass checks again.
 */
export async function withCopyChecks(
  ctx: ShadowDayApi,
  companyId: string,
  day: ShadowDay,
  snapshot: MergeSnapshot,
  view: PassView,
  now: Date,
): Promise<ShadowDay> {
  try {
    const reader = paperclipCopies(ctx, companyId);
    return { ...day, copies: await checkCopies(snapshot, view, day.copies, reader, now) };
  } catch (error) {
    ctx.logger.error(
      `Merge control: couldn't read the approvals' Paperclip copies: ${(error as Error).message}`,
      { companyId },
    );
    return day;
  }
}
