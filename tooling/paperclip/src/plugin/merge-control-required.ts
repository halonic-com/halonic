import { emptyRepos, readSettings } from "./job.ts";
import type { MergeControlApi, MergeControlSettings, PassResult } from "./merge-control-job.ts";
import type { PassLock } from "./merge-control-lock.ts";
import { emptySecret, refuseOnEmpty } from "./required-settings.ts";

/**
 * The pass merge control refuses while a required setting is empty
 * (HAL-18132 item 4), checked before the lock, so it reads, decides and
 * stores nothing; undefined when every one is set. The queue login is
 * required in shadow mode too: without it the Merger's actions read as none.
 */
export async function refusedForEmpty(
  ctx: MergeControlApi,
  lock: PassLock,
  companyId: string,
  config: Readonly<Record<string, unknown>>,
  settings: MergeControlSettings,
): Promise<PassResult | undefined> {
  const githubToken = readSettings(config).token;
  const actOnly = settings.mode === "act" ? ["mergeQueueToken"] : [];
  const empty = [
    ...emptyRepos(config),
    ...(settings.rules.queueLogin === "" ? ["mergerLogin"] : []),
    ...(await emptySecret(ctx, githubToken, companyId, "githubToken")),
    ...(settings.mode === "act"
      ? await emptySecret(ctx, settings.queueToken, companyId, "mergeQueueToken")
      : []),
  ];
  const summary = await refuseOnEmpty(
    { ...ctx, state: lock.state },
    {
      companyId,
      job: "Merge control",
      required: ["repos", "mergerLogin", "githubToken", ...actOnly],
      empty,
      alertTask: settings.alertTask,
      dryRun: false,
    },
  );
  return summary === undefined
    ? undefined
    : { degraded: true, summary: `Merge control: ${summary}` };
}
