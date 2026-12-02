import type { PluginIssuesClient } from "@paperclipai/plugin-sdk";
import { manifest } from "./manifest.ts";
import { type MergeStateClient, mergeControlNamespace } from "./merge-control-lock.ts";

/**
 * Restart-safe wakes and comments for merge control (HAL-18132 item 7).
 * A pass saves its state once, at its end; a restart between a wake and
 * that save would make the next pass send the same wake again. So before
 * each wake, comment or review task the pass records the step's key
 * (`<kind>:<pr>:<head>`) in a state entry of its own, and first looks for
 * the step on its target: a comment carrying the key's marker among the
 * task's newest, or a task created with the key as its origin. A lost
 * state write then can't send the same step twice, and a step whose send
 * failed is still sent on the next pass.
 */

/** The steps' keys, each with when it was first recorded (ISO). */
export type SentKeys = Readonly<Record<string, string>>;

/** How long a key is kept: a step that comes back after this is new. */
const keepMs = 7 * 24 * 60 * 60_000;

/** How many of the target's newest comments are searched for a marker. */
const newestComments = 50;

/** A found review task in these is never reused: Paperclip won't wake it. */
const closedStatuses: ReadonlySet<string> = new Set(["done", "cancelled"]);

/** The origin of a review task merge control creates, so it can be found again. */
export const reviewTaskOrigin = `plugin:${manifest.id}:merge-control-review` as const;

/** The state entry of the sent keys, next to the pass's own. */
export function sentStateKey(companyId: string) {
  return {
    scopeKind: "company",
    scopeId: companyId,
    namespace: mergeControlNamespace,
    stateKey: "sent",
  } as const;
}

/** A step's key: its kind, the pull request and the head. */
export function sentKey(kind: string, pull: number, head: string): string {
  return `${kind}:${pull}:${head}`;
}

/** The hidden line a comment carries, so a later pass finds it. */
export function sentMarker(key: string): string {
  return `<!-- merge-control: ${key} -->`;
}

/** The part of the plugin context the record reads. */
export interface SentApi {
  readonly issues: Pick<PluginIssuesClient, "listComments" | "list">;
}

/** One pass's record of its steps. */
export interface SentLog {
  /**
   * Runs `send` once per key: answers `already` when an earlier attempt's
   * comment, with `marker` in its body, is on `task`.
   */
  comment(
    key: string,
    task: string,
    send: (marker: string) => Promise<void>,
  ): Promise<"sent" | "already">;
  /** Creates a task once per key: answers the earlier attempt's task when one is still open. */
  task(key: string, create: (originId: string) => Promise<string>): Promise<string>;
}

function kept(keys: SentKeys, now: Date): Record<string, string> {
  const since = now.getTime() - keepMs;
  return Object.fromEntries(
    Object.entries(keys).filter(([, at]) => (Date.parse(at) || 0) >= since),
  );
}

/** The pass's record, over the keys stored for the company. */
export async function sentLog(
  api: SentApi,
  state: MergeStateClient,
  companyId: string,
  now: Date,
): Promise<SentLog> {
  let keys = kept(((await state.get(sentStateKey(companyId))) ?? {}) as SentKeys, now);
  const record = async (key: string) => {
    keys = { ...keys, [key]: now.toISOString() };
    await state.set(sentStateKey(companyId), keys);
  };
  // The target is checked even for a key the state doesn't have: a reinstall may have cleared it.
  return {
    async comment(key, task, send) {
      const marker = sentMarker(key);
      const comments = await api.issues.listComments(task, companyId);
      if (comments.slice(-newestComments).some((comment) => comment.body.includes(marker))) {
        return "already";
      }
      await record(key);
      await send(marker);
      return "sent";
    },
    async task(key, create) {
      const found = await api.issues.list({
        companyId,
        originKind: reviewTaskOrigin,
        originId: key,
      });
      // A close step may have closed it since (the ask went away and came back): a new one then.
      const open = found.find((issue) => !closedStatuses.has(issue.status));
      if (open !== undefined) {
        return open.id;
      }
      await record(key);
      return await create(key);
    },
  };
}
