import type {
  PluginIssuesClient,
  PluginLogger,
  PluginSecretsClient,
  PluginStateClient,
} from "@paperclipai/plugin-sdk";
import { resolveSecretSetting, SettingUnreadable } from "./secret-setting.ts";

/**
 * A job's required settings (HAL-18132 item 4): while one is empty, the job
 * refuses its pass instead of serving empty data, and posts one warning per
 * empty setting on the reader alert task. It warns again only after the
 * setting was filled and then emptied again. Nothing here holds a value:
 * only the settings' names are logged, posted or kept.
 */

/** What the check needs from the plugin context. */
export interface RequiredSettingsApi {
  readonly state: Pick<PluginStateClient, "get" | "set">;
  readonly issues: Pick<PluginIssuesClient, "createComment">;
  readonly logger: Pick<PluginLogger, "info" | "error">;
}

/** One job's check at one pass. */
export interface RequiredSettingsCheck {
  readonly companyId: string;
  /** The job's name in logs and warnings, such as "Merge control". */
  readonly job: string;
  /** Every setting the job requires at this pass. */
  readonly required: readonly string[];
  /** The ones of them that are empty. */
  readonly empty: readonly string[];
  readonly alertTask: string;
  readonly dryRun: boolean;
}

/** What the check keeps between passes: the settings it last warned about. */
interface StoredWarnings {
  readonly version: 1;
  readonly warned: readonly string[];
}

const stateKey = (companyId: string, job: string) =>
  ({
    scopeKind: "company",
    scopeId: companyId,
    namespace: "required-settings",
    stateKey: job.toLowerCase().replaceAll(" ", "-"),
  }) as const;

/**
 * `[setting]` when a secret setting is unset, empty or not bound to the
 * plugin, else none. An outage isn't an empty setting: it is thrown on.
 */
export async function emptySecret(
  ctx: { readonly secrets: Pick<PluginSecretsClient, "resolve"> },
  ref: Parameters<PluginSecretsClient["resolve"]>[0] | undefined,
  companyId: string,
  setting: string,
): Promise<string[]> {
  try {
    await resolveSecretSetting(ctx.secrets, ref, companyId, setting);
    return [];
  } catch (error) {
    if (error instanceof SettingUnreadable) {
      return [setting];
    }
    throw error;
  }
}

/** The pass summary for empty settings, such as `not configured: repos, mergerLogin`. */
export function notConfigured(empty: readonly string[]): string {
  return `not configured: ${empty.join(", ")}`;
}

/** The board warning for one empty setting. */
export function emptySettingWarning(job: string, setting: string): string {
  return `${job}: the required setting \`${setting}\` is empty, so it runs no pass until the board sets it.`;
}

/**
 * Warns about each newly empty setting: saves them as warned first, then
 * posts; a failed post saves the warned ones before it back, so the next
 * pass posts only the rest again. A setting the job requires and finds
 * filled is dropped from the warned ones, so emptying it again warns again.
 */
async function warnNew(ctx: RequiredSettingsApi, check: RequiredSettingsCheck): Promise<void> {
  const key = stateKey(check.companyId, check.job);
  const stored = (await ctx.state.get(key)) as StoredWarnings | null;
  const before = stored?.version === 1 ? stored.warned : [];
  const kept = before.filter(
    (setting) => !check.required.includes(setting) || check.empty.includes(setting),
  );
  const fresh = check.empty.filter((setting) => !kept.includes(setting));
  if (fresh.length === 0 && kept.length === before.length) {
    return;
  }
  await ctx.state.set(key, { version: 1, warned: [...kept, ...fresh] });
  const posted: string[] = [];
  for (const setting of fresh) {
    const text = emptySettingWarning(check.job, setting);
    if (check.dryRun || check.alertTask === "") {
      const why = check.dryRun ? "dry run" : "no task set";
      ctx.logger.info(`Required setting warning (${why}): ${text}`, { companyId: check.companyId });
      continue;
    }
    try {
      await ctx.issues.createComment(check.alertTask, text, check.companyId);
      posted.push(setting);
    } catch (error) {
      ctx.logger.error(
        `${check.job}: couldn't post the required setting warning: ${(error as Error).name}`,
        { companyId: check.companyId },
      );
      await ctx.state.set(key, { version: 1, warned: [...kept, ...posted] });
      return;
    }
  }
}

/** What each worker's logger has logged, so a refusal is logged once per start: the host gives a worker one logger. */
const loggedBy = new WeakMap<object, Set<string>>();

/**
 * The summary of a pass the job refuses, or undefined when every required
 * setting is filled. The empty settings are logged by name once per start
 * and set of settings; the board warning is what stays visible.
 */
export async function refuseOnEmpty(
  ctx: RequiredSettingsApi,
  check: RequiredSettingsCheck,
): Promise<string | undefined> {
  await warnNew(ctx, check);
  if (check.empty.length === 0) {
    return undefined;
  }
  const summary = notConfigured(check.empty);
  const logged = loggedBy.get(ctx.logger) ?? new Set<string>();
  loggedBy.set(ctx.logger, logged);
  const key = `${check.job}\n${check.companyId}\n${summary}`;
  if (!logged.has(key)) {
    logged.add(key);
    const them = check.empty.length === 1 ? "it" : "them";
    ctx.logger.error(`${check.job}: ${summary}; it runs no pass until the board sets ${them}.`, {
      companyId: check.companyId,
    });
  }
  return summary;
}
