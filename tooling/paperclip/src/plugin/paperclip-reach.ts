import { AsyncLocalStorage } from "node:async_hooks";
import {
  PLUGIN_RPC_ERROR_CODES,
  type PluginConfigClient,
  type PluginIssuesClient,
  type PluginLogger,
} from "@paperclipai/plugin-sdk";
import { amsterdamTime } from "../amsterdam-time.ts";
import { readSettings } from "./job.ts";

/**
 * Passes that can't reach Paperclip (HAL-18132 item 6, after the 25 Nov
 * outage nobody was alerted to).
 *
 * The plugin calls Paperclip in-process through its context, and the PR
 * watcher also reads Paperclip's API with `fetch`. A pass whose Paperclip
 * call fails on the way there (the host timed out or isn't running, the
 * network failed, a 5xx, or an empty 403 from Cloudflare Access) ends as
 * `paperclip-unreachable`: from that call on, every Paperclip call in the
 * pass fails at once, so it decides and writes nothing on old data. An
 * answer from Paperclip, such as a refused scope or a task that can't be
 * woken, is not an outage and is left to the pass.
 *
 * The gap is counted per company across the guarded jobs; the first pass
 * that works again posts one comment on the reader alert task (HAL-16007).
 * No Cloudflare Access header or service token goes into any client.
 */

/** Why a Paperclip call didn't reach Paperclip. */
export interface Unreachable {
  readonly reason: string;
  /** An empty 403: Cloudflare Access refused the request before Paperclip saw it. */
  readonly emptyForbidden: boolean;
}

/** The empty 403's wording, in the pass summary and the recovery comment. */
export const emptyForbiddenText =
  "empty 403: likely a Cloudflare Access audience mismatch (path under the wrong Access app)";

/** Thrown for every Paperclip call after the first failure in a pass. */
export class PaperclipUnreachable extends Error {
  readonly unreachable: Unreachable;

  constructor(unreachable: Unreachable) {
    super(`Paperclip unreachable: ${reasonText(unreachable)}`);
    this.unreachable = unreachable;
  }
}

const reasonText = (unreachable: Unreachable) =>
  unreachable.emptyForbidden ? emptyForbiddenText : unreachable.reason;

const transportCodes: readonly unknown[] = [
  PLUGIN_RPC_ERROR_CODES.TIMEOUT,
  PLUGIN_RPC_ERROR_CODES.WORKER_UNAVAILABLE,
];

/** A failed in-process call that never got Paperclip's answer, or undefined for an answer. */
export function unreachableCall(error: unknown): Unreachable | undefined {
  const { code, message } = error as { code?: unknown; message?: unknown };
  const text = typeof message === "string" ? message : String(error);
  if (transportCodes.includes(code) || /worker RPC host is not running/.test(text)) {
    return { reason: text, emptyForbidden: false };
  }
  return undefined;
}

/** The Paperclip clients in the plugin context whose calls are watched. */
const paperclipClients = ["agents", "companies", "config", "entities", "issues", "state"];

/** One pass's record: the first failure, once there is one. */
interface PassRecord {
  failure: Unreachable | undefined;
}

/** A Paperclip API fetch, as the PR watcher's reviewer run reads use it. */
export type PaperclipFetch = (url: string, init?: RequestInit) => Promise<Response>;

/** What a gap keeps until Paperclip answers again. */
export interface Gap {
  readonly start: Date;
  readonly skipped: Map<string, number>;
  last: Unreachable;
}

/** The part of the plugin context the guard uses for itself, so tests can fake it. */
export interface ReachApi {
  readonly config: Pick<PluginConfigClient, "get">;
  readonly issues: Pick<PluginIssuesClient, "createComment">;
  readonly logger: Pick<PluginLogger, "info" | "error">;
}

/** A pass the guard runs: one company, one time. */
export type GuardedPass = (companyId: string, now: Date) => Promise<void>;

/** The recovery comment for the reader alert task. */
export function recoveryText(gap: Gap, end: Date): string {
  const passes = [...gap.skipped.values()].reduce((sum, count) => sum + count, 0);
  const byJob = [...gap.skipped.entries()].map(([job, count]) => `${job} ${count}`).join(", ");
  return [
    `Paperclip unreachable from ${amsterdamTime(gap.start)} to ${amsterdamTime(end)}: ${passes} skipped ${passes === 1 ? "pass" : "passes"} (${byJob}).`,
    `Last error: ${reasonText(gap.last)}.`,
  ].join("\n");
}

/** Runs one Paperclip call: fails at once after the pass's first failure, records a new one. */
type Watch = <T>(
  call: () => Promise<T>,
  classify: (error: unknown) => Unreachable | undefined,
) => Promise<T>;

function watchOf(passes: AsyncLocalStorage<PassRecord>): Watch {
  return async (call, classify) => {
    const record = passes.getStore();
    if (record?.failure !== undefined) {
      throw new PaperclipUnreachable(record.failure);
    }
    try {
      return await call();
    } catch (error) {
      const failure = classify(error);
      if (record !== undefined && failure !== undefined) {
        record.failure = failure;
      }
      throw error;
    }
  };
}

/** A client whose methods, nested clients' too (`issues.relations`), go through `watch`. */
function watchedClient<T extends object>(target: T, watch: Watch): T {
  return new Proxy(target, {
    get(object, key, receiver) {
      const value = Reflect.get(object, key, receiver);
      if (typeof value === "function") {
        return (...args: unknown[]) =>
          watch(async () => await value.apply(object, args), unreachableCall);
      }
      return value !== null && typeof value === "object" ? watchedClient(value, watch) : value;
    },
  });
}

/** The plugin context with its Paperclip clients watched and everything else as it was. */
function watchedContext<Context extends object>(ctx: Context, watch: Watch): Context {
  return new Proxy(ctx, {
    get(object, key, receiver) {
      const value = Reflect.get(object, key, receiver);
      const isPaperclip = typeof key === "string" && paperclipClients.includes(key);
      return isPaperclip && value !== null && typeof value === "object"
        ? watchedClient(value, watch)
        : value;
    },
  });
}

/** A Paperclip API fetch whose failures to get there end the pass. */
function watchedFetch(fetch: PaperclipFetch, watch: Watch): PaperclipFetch {
  return (url, init) =>
    watch(
      async () => {
        const response = await fetch(url, init);
        const unreachable = await unreachableResponse(response);
        if (unreachable !== undefined) {
          throw new PaperclipUnreachable(unreachable);
        }
        return response;
      },
      (error) =>
        error instanceof PaperclipUnreachable
          ? error.unreachable
          : { reason: `fetch failed: ${(error as Error).message}`, emptyForbidden: false },
    );
}

/** The gaps per company: counts skipped passes, and posts the recovery once one ends. */
function gapLog(ctx: ReachApi) {
  const gaps = new Map<string, Gap>();
  return {
    skipped(job: string, companyId: string, failure: Unreachable, now: Date): void {
      const gap = gaps.get(companyId) ?? { start: now, skipped: new Map(), last: failure };
      gap.skipped.set(job, (gap.skipped.get(job) ?? 0) + 1);
      gap.last = failure;
      gaps.set(companyId, gap);
      const line = `${job}: paperclip-unreachable (${reasonText(failure)}), nothing decided on this pass.`;
      ctx.logger.error(line, { companyId });
    },
    /** A failed post keeps the gap, so the next pass that works posts it. */
    async reached(job: string, companyId: string, now: Date): Promise<void> {
      const gap = gaps.get(companyId);
      if (gap === undefined) {
        return;
      }
      try {
        const config = await ctx.config.get(companyId);
        const alertTask = readSettings(config ?? {}).watchers.tasks.readerAlertTask;
        const text = recoveryText(gap, now);
        if (alertTask === "") {
          ctx.logger.info(text, { companyId });
        } else {
          await ctx.issues.createComment(alertTask, text, companyId);
        }
        gaps.delete(companyId);
      } catch (error) {
        const line = `${job}: couldn't post the Paperclip recovery: ${(error as Error).message}`;
        ctx.logger.error(line, { companyId });
      }
    },
  };
}

/**
 * Watches a pass's Paperclip calls, ends a pass that can't reach Paperclip
 * as `paperclip-unreachable`, and reports the gap once it is over.
 */
export function paperclipReach<Context extends object>(ctx: Context & ReachApi) {
  const passes = new AsyncLocalStorage<PassRecord>();
  const watch = watchOf(passes);
  const gaps = gapLog(ctx);
  /** The pass, guarded: an unreachable pass is counted and logged, not thrown. */
  const guard =
    (job: string, pass: GuardedPass): GuardedPass =>
    async (companyId, now) => {
      const record: PassRecord = { failure: undefined };
      let failed: unknown;
      try {
        await passes.run(record, () => pass(companyId, now));
      } catch (error) {
        failed = error;
      }
      if (record.failure !== undefined) {
        gaps.skipped(job, companyId, record.failure, now);
        return;
      }
      await gaps.reached(job, companyId, now);
      if (failed !== undefined) {
        throw failed;
      }
    };
  return {
    context: watchedContext(ctx, watch),
    fetch: (fetch: PaperclipFetch) => watchedFetch(fetch, watch),
    guard,
  };
}

/** A response that came from the way to Paperclip, not from Paperclip; undefined for Paperclip's own. */
export async function unreachableResponse(response: Response): Promise<Unreachable | undefined> {
  if (response.status === 403 && (await response.clone().text()).trim() === "") {
    return { reason: "empty 403", emptyForbidden: true };
  }
  if (response.status >= 502 && response.status <= 504) {
    return { reason: `HTTP ${response.status}`, emptyForbidden: false };
  }
  return undefined;
}
