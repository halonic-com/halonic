import type { PluginLogger } from "@paperclipai/plugin-sdk";
import type { ActResult } from "../merge-control/act.ts";
import { type Forced, noCalls, passBudget } from "../merge-control/budget.ts";
import type { ReadRefused } from "../merge-control/read-client.ts";
import type { MergeControlSettings, PassResult, StoredMergeControl } from "./merge-control-job.ts";
import { type MergeStateClient, passStateKey } from "./merge-control-lock.ts";
import { reportUnreadable, type SettingUnreadable } from "./secret-setting.ts";

/**
 * The passes that end degraded before they decide anything: one still
 * waiting out the budget, one whose read GitHub refused, and one a secret
 * setting stops.
 */

/**
 * A pass the budget stops before it reads: a degraded pass's wait isn't
 * over. Returns undefined when the pass may read.
 */
export function waiting(stored: StoredMergeControl, now: Date): PassResult | undefined {
  const until = stored.budget?.skipUntil ?? null;
  if (until === null || Date.parse(until) <= now.getTime()) {
    return undefined;
  }
  return {
    degraded: true,
    summary: `GitHub budget: degraded, this pass waits until ${until.slice(11, 16)} UTC`,
  };
}

/** A pass whose read the reader refused: degraded, its budget kept, nothing decided. */
export async function refusedPass(
  stateClient: MergeStateClient,
  companyId: string,
  stored: StoredMergeControl,
  refused: ReadRefused,
  settings: MergeControlSettings,
  now: Date,
): Promise<PassResult> {
  const reads = refused.calls ?? noCalls;
  const why = refused.message.replace(/\.$/, "");
  const budget = passBudget(
    stored.budget,
    { read: reads, write: noCalls },
    settings.budget,
    now,
    refused.notBefore === undefined ? { why } : { why, notBefore: refused.notBefore },
  );
  await stateClient.set(passStateKey(companyId), { ...stored, budget: budget.stored });
  return { degraded: true, summary: budget.summary };
}

/**
 * Why a pass whose writes GitHub's limit refused degrades (HAL-18132), or
 * undefined when none was: the next pass waits until GitHub's `retry-after`,
 * capped by the budget.
 */
export function writeLimitForced(results: readonly ActResult[]): Forced | undefined {
  const limit = results.find((result) => result.limit !== undefined)?.limit;
  if (limit === undefined) {
    return undefined;
  }
  const why = "GitHub's limit refused a write";
  return limit.notBefore === undefined ? { why } : { why, notBefore: limit.notBefore };
}

/** A pass a secret setting stops: it reads, decides and stores nothing, and is reported once per start. */
export function unreadablePass(
  logger: Pick<PluginLogger, "error">,
  companyId: string,
  error: SettingUnreadable,
): PassResult {
  reportUnreadable(logger, "Merge control", companyId, error);
  return { degraded: true, summary: `Merge control: ${error.message}` };
}
