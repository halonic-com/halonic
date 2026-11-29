import type { PluginLogger, PluginStateClient } from "@paperclipai/plugin-sdk";
import type { HostApi } from "../plugin/host.ts";

/** The part of the plugin context the watchers use. */
export interface WatchersApi extends HostApi {
  readonly state: Pick<PluginStateClient, "get" | "set">;
  readonly logger: Pick<PluginLogger, "info" | "error">;
}

/** Where a watcher keeps its state between passes, per company. */
export function stateKey(companyId: string, name: string) {
  return {
    scopeKind: "company",
    scopeId: companyId,
    namespace: "merge-watchers",
    stateKey: name,
  } as const;
}

/** A watcher's saved state, or `empty` when none or another version is saved. */
export async function load<T extends { version: 1 }>(
  ctx: WatchersApi,
  companyId: string,
  name: string,
  empty: T,
): Promise<T> {
  const stored = (await ctx.state.get(stateKey(companyId, name))) as { version?: unknown } | null;
  return stored?.version === 1 ? (stored as T) : empty;
}

/**
 * Comments on the task and wakes its holder, or only logs in a dry run or
 * without a task set. `key` makes a repeated wake-up a no-op.
 */
export async function post(
  ctx: WatchersApi,
  companyId: string,
  options: { taskId: string; body: string; key: string; dryRun: boolean; what: string },
): Promise<void> {
  const { taskId, body, key, dryRun, what } = options;
  if (dryRun || taskId === "") {
    const why = dryRun ? "dry run" : "no task set";
    ctx.logger.info(`${what} (${why}): ${body}`, { companyId });
    return;
  }
  await ctx.issues.createComment(taskId, body, companyId);
  // A plugin's comment wakes nobody, so the wake-up is its own call.
  await ctx.issues.requestWakeup(taskId, companyId, {
    reason: "merge_watchers",
    idempotencyKey: `merge-watchers ${taskId} ${key}`,
  });
}
