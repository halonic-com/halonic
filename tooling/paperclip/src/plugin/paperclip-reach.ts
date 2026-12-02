import { AsyncLocalStorage } from "node:async_hooks";
import type { PluginConfigClient, PluginIssuesClient, PluginLogger } from "@paperclipai/plugin-sdk";
import { amsterdamTime } from "../amsterdam-time.ts";
import { readSettings } from "./job.ts";
import {
  LoggedFailures,
  PaperclipUnreachable,
  reasonText,
  type Unreachable,
  unreachableCall,
  unreachableFetch,
  unreachableResponse,
} from "./paperclip-unreachable.ts";

/**
 * Passes that can't reach Paperclip (HAL-18132 item 6, after the 25 Nov
 * outage nobody was alerted to).
 *
 * The plugin calls Paperclip in-process through its context, and the PR
 * watcher also reads Paperclip's API with `fetch`. A pass whose Paperclip
 * call fails on the way there (the host timed out or isn't running, the
 * network failed, a 5xx, or an empty 403 from Cloudflare Access) ends as
 * `paperclip-unreachable`: from that call on, every Paperclip call in the
 * pass fails at once, and so does every GitHub call through `http`, so it
 * decides nothing more on old data. A bug of its own is still thrown. Its state
 * save still goes out, since it only records what the pass already did; if
 * Paperclip is still down, it fails by itself. An answer from Paperclip,
 * such as a refused scope or a task that can't be woken, is not an outage
 * and is left to the pass.
 *
 * The gap is counted per company; it ends once every job that skipped a
 * pass in it has had a good pass, which posts one comment on the reader
 * alert task (HAL-16007). The gap lives in the worker's memory: a restart
 * drops it, and the restart-safe start-up (item 7) reports the restart.
 * No Cloudflare Access header or service token goes into any client.
 */

/** The Paperclip clients in the plugin context whose calls are watched. */
const paperclipClients = [
  "agents",
  "companies",
  "config",
  "entities",
  "issues",
  "projects",
  "secrets",
  "state",
];

/**
 * Clients that aren't Paperclip but act on what the pass read: GitHub's
 * writes go through `http`. After a failure they fail at once too, so the
 * pass decides nothing on GitHub from data it read before Paperclip went
 * away; their own failures are never counted as Paperclip's.
 */
const heldClients = ["http"];

/** Calls that go out even after a failure: the state save records what the pass already did. */
const alwaysThrough = new Set(["state.set"]);

/** One pass's record: the first failure, once there is one. */
interface PassRecord {
  failure: Unreachable | undefined;
}

/** A Paperclip API fetch, as the PR watcher's reviewer run reads use it. */
export type PaperclipFetch = (url: string, init?: RequestInit) => Promise<Response>;

/** What a gap keeps until every job in it reaches Paperclip again. */
export interface Gap {
  readonly start: Date;
  readonly skipped: Map<string, number>;
  /** The jobs whose last pass in the gap was unreachable. */
  readonly down: Set<string>;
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
  through?: boolean,
) => Promise<T>;

function watchOf(passes: AsyncLocalStorage<PassRecord>): Watch {
  return async (call, classify, through = false) => {
    const record = passes.getStore();
    if (record?.failure !== undefined && !through) {
      throw new PaperclipUnreachable(record.failure);
    }
    try {
      return await call();
    } catch (error) {
      const failure = classify(error);
      if (record !== undefined && record.failure === undefined && failure !== undefined) {
        record.failure = failure;
      }
      throw error;
    }
  };
}

/**
 * A client whose methods, nested clients' too (`issues.relations`), go
 * through `watch`; a held client's failures are never counted.
 */
function watchedClient<T extends object>(target: T, path: string, watch: Watch, counts = true): T {
  return new Proxy(target, {
    get(object, key, receiver) {
      const value = Reflect.get(object, key, receiver);
      const name = `${path}.${String(key)}`;
      if (typeof value === "function") {
        return (...args: unknown[]) =>
          watch(
            async () => await value.apply(object, args),
            (error) => (counts ? unreachableCall(error, name) : undefined),
            alwaysThrough.has(name),
          );
      }
      return value !== null && typeof value === "object"
        ? watchedClient(value, name, watch, counts)
        : value;
    },
  });
}

/** The plugin context with its Paperclip and held clients watched and everything else as it was. */
function watchedContext<Context extends object>(ctx: Context, watch: Watch): Context {
  return new Proxy(ctx, {
    get(object, key, receiver) {
      const value = Reflect.get(object, key, receiver);
      if (typeof key !== "string" || value === null || typeof value !== "object") {
        return value;
      }
      if (paperclipClients.includes(key)) {
        return watchedClient(value, key, watch);
      }
      return heldClients.includes(key) ? watchedClient(value, key, watch, false) : value;
    },
  });
}

/**
 * Whether a pass's own error is the outage it hit, not a bug of its own:
 * the outage itself, or a count of failures the pass already logged.
 */
function isOutage(error: unknown): boolean {
  return (
    error instanceof PaperclipUnreachable ||
    error instanceof LoggedFailures ||
    unreachableCall(error) !== undefined ||
    unreachableFetch(error) !== undefined
  );
}

/** A Paperclip API fetch whose failures to get there end the pass. */
function watchedFetch(fetch: PaperclipFetch, watch: Watch): PaperclipFetch {
  return (url, init) =>
    watch(async () => {
      const response = await fetch(url, init);
      const unreachable = await unreachableResponse(response);
      if (unreachable !== undefined) {
        throw new PaperclipUnreachable(unreachable);
      }
      return response;
    }, unreachableFetch);
}

/** A gap whose recovery failed to post, folded into any gap opened since. */
function keptGap(failed: Gap, newer: Gap | undefined): Gap {
  if (newer === undefined) {
    return failed;
  }
  const skipped = new Map(failed.skipped);
  for (const [job, count] of newer.skipped) {
    skipped.set(job, (skipped.get(job) ?? 0) + count);
  }
  return { start: failed.start, skipped, down: newer.down, last: newer.last };
}

/** The gaps per company: counts skipped passes, and posts the recovery once one ends. */
function gapLog(ctx: ReachApi) {
  const gaps = new Map<string, Gap>();
  return {
    skipped(job: string, companyId: string, failure: Unreachable, now: Date): void {
      const gap = gaps.get(companyId) ?? {
        start: now,
        skipped: new Map(),
        down: new Set(),
        last: failure,
      };
      gap.skipped.set(job, (gap.skipped.get(job) ?? 0) + 1);
      gap.down.add(job);
      gap.last = failure;
      gaps.set(companyId, gap);
      const line = `${job}: paperclip-unreachable (${reasonText(failure)}); its later Paperclip calls failed at once, apart from its state save.`;
      ctx.logger.error(line, { companyId });
    },
    /** A gap ends when its last down job works again; a failed post keeps it for the next good pass. */
    async reached(job: string, companyId: string, now: Date): Promise<void> {
      const gap = gaps.get(companyId);
      if (gap === undefined) {
        return;
      }
      gap.down.delete(job);
      if (gap.down.size > 0) {
        return;
      }
      // Out of the map before the first await, so two passes ending together post it once.
      gaps.delete(companyId);
      try {
        const config = await ctx.config.get(companyId);
        const alertTask = readSettings(config ?? {}).watchers.tasks.readerAlertTask;
        const text = recoveryText(gap, now);
        if (alertTask === "") {
          ctx.logger.info(text, { companyId });
        } else {
          await ctx.issues.createComment(alertTask, text, companyId);
        }
      } catch (error) {
        gaps.set(companyId, keptGap(gap, gaps.get(companyId)));
        // Only the code, like every reason here: a message could quote a key or URL.
        const why = unreachableCall(error, "issues.createComment");
        const reason = why === undefined ? (error as Error).name : reasonText(why);
        const line = `${job}: couldn't post the Paperclip recovery: ${reason}`;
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
        // A bug of the pass's own still fails the job, so an outage never hides it.
        if (failed !== undefined && !isOutage(failed)) {
          throw failed;
        }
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
