import type { PluginLogger, PluginSecretsClient } from "@paperclipai/plugin-sdk";
import { unreachableCall } from "./paperclip-unreachable.ts";

/**
 * A secret setting a job needs and can't read (HAL-18132): empty, or not
 * bound to the plugin ("Secret is not bound to plugin", 25 Nov). The job
 * then runs no pass. Its message names the setting and never the value or
 * the host's own error, which could quote it.
 */
export class SettingUnreadable extends Error {
  readonly setting: string;

  constructor(setting: string) {
    super(`not configured: ${setting} (empty, not bound to the plugin or unreadable)`);
    this.setting = setting;
  }
}

/** Reads a secret setting; an empty or unreadable one throws `SettingUnreadable`. */
export async function resolveSecretSetting(
  secrets: Pick<PluginSecretsClient, "resolve">,
  ref: Parameters<PluginSecretsClient["resolve"]>[0] | undefined,
  companyId: string,
  setting: string,
): Promise<string> {
  if (ref === undefined) {
    throw new SettingUnreadable(setting);
  }
  let value: string;
  try {
    value = await secrets.resolve(ref, { companyId });
  } catch (error) {
    // An outage isn't a missing setting: the pass ends as paperclip-unreachable (HAL-18132).
    if (unreachableCall(error) !== undefined) {
      throw error;
    }
    throw new SettingUnreadable(setting);
  }
  if (value === "") {
    throw new SettingUnreadable(setting);
  }
  return value;
}

/**
 * What each worker's logger has reported, so each setting is reported once
 * per start: the host gives a started worker one logger.
 */
const reportedBy = new WeakMap<object, Set<string>>();

/** Logs a job's unreadable setting as an error, once per start, company and setting. */
export function reportUnreadable(
  logger: Pick<PluginLogger, "error">,
  job: string,
  companyId: string,
  error: SettingUnreadable,
): void {
  const key = `${job}\n${companyId}\n${error.setting}`;
  const reported = reportedBy.get(logger) ?? new Set<string>();
  reportedBy.set(logger, reported);
  if (reported.has(key)) {
    return;
  }
  reported.add(key);
  logger.error(`${job}: ${error.message}; it runs no pass until the setting is fixed.`, {
    companyId,
  });
}

/**
 * Reads a secret setting for a job; one it can't read is reported once per
 * start and gives undefined, so the job runs no pass.
 */
export async function readSecret(
  ctx: {
    readonly secrets: Pick<PluginSecretsClient, "resolve">;
    readonly logger: Pick<PluginLogger, "error">;
  },
  job: string,
  ref: Parameters<PluginSecretsClient["resolve"]>[0] | undefined,
  companyId: string,
  setting: string,
): Promise<string | undefined> {
  try {
    return await resolveSecretSetting(ctx.secrets, ref, companyId, setting);
  } catch (error) {
    if (!(error instanceof SettingUnreadable)) {
      throw error;
    }
    reportUnreadable(ctx.logger, job, companyId, error);
    return undefined;
  }
}
