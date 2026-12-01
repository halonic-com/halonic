import { type Fetch, type GitHubGet, gitHubApi } from "../pr-watcher/github.ts";
import { type GitHubQuery, gitHubQueryReader } from "../snapshot/graphql.ts";
import { type PassCalls, type Pool, type PoolLimit, retryAt, unknownLimit } from "./budget.ts";
import { type BoundedCache, boundedCache } from "./facts-cache.ts";

/**
 * One pass's GitHub reader on the read-only App token (HAL-17913). The host
 * writes a fresh installation token into the `githubToken` secret every
 * 10 minutes, so the token is read once at the start of each pass and
 * never kept across passes; a 401 reads it once more and retries once.
 * REST GETs send the ETag of the last answer, and GitHub doesn't charge a
 * 304. Every request is counted with the lowest remaining limit GitHub
 * named, in its headers or a query's `rateLimit`, for REST and GraphQL
 * apart. GitHub's secondary limit (a 403 or 429 with `retry-after` or that
 * message) refuses the pass, so it degrades instead of failing. The token is
 * never put in an error, a log line or the cache.
 */

/** A `fetch` whose answers may carry headers, for the rate-limit and ETag ones. */
export type ReadFetch = (
  url: string,
  init: Parameters<Fetch>[1],
) => Promise<
  Pick<Response, "ok" | "status" | "json"> & { readonly headers?: Pick<Headers, "get"> }
>;

/** The last answer to a GET, by address, for its ETag. */
export type EtagCache = BoundedCache<{ readonly etag: string; readonly body: unknown }>;

/** An empty ETag store, one per company. */
export function etagCache(): EtagCache {
  return boundedCache();
}

/** A read the pass can't recover from: the token refused twice, or GitHub's limit used up. */
export class ReadRefused extends Error {
  /** What the pass had sent before it, once the reader adds it. */
  calls: PassCalls | undefined;
  /** When GitHub allows the next read, ISO: its `retry-after`, or the used-up pool's reset. */
  notBefore: string | undefined;
}

/** What a pass reads GitHub with, and what it cost. */
export interface PassReader {
  readonly get: GitHubGet;
  readonly query: GitHubQuery;
  calls(): PassCalls;
}

type Outcome = {
  readonly status: number;
  readonly value?: unknown;
  readonly error?: Error;
  /** Seconds from GitHub's `retry-after` header on a refused answer. */
  readonly retryAfter?: number | null;
};

const baseHeaders = {
  accept: "application/vnd.github+json",
  "x-github-api-version": "2022-11-28",
  // GitHub refuses a request without a User-Agent, and the host's fetch adds none.
  "user-agent": "halonic-agent-tools",
};

function headerNumber(response: Awaited<ReturnType<ReadFetch>>, name: string): number | null {
  const value = response.headers?.get(name);
  if (value === null || value === undefined || value.trim() === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

async function messageOf(response: Pick<Response, "json">): Promise<string> {
  try {
    const body = (await response.json()) as { message?: unknown } | null;
    return typeof body?.message === "string" ? `: ${body.message}` : "";
  } catch {
    return "";
  }
}

const notModified = /Invalid response status code 304\b/;

/**
 * Whether a fetch error is the plugin SDK failing to rebuild a 304: its worker
 * rebuilds the host's answer as `new Response(body, …)`, which refuses a 304
 * (HAL-20170).
 */
const unchangedAnswer = (error: unknown) =>
  error instanceof TypeError && notModified.test(error.message);

/** One GET with the last answer's ETag; a 304 gives that answer back. */
async function getOnce(
  options: { readonly fetch: ReadFetch; readonly token: string; readonly etags: EtagCache },
  path: string,
): Promise<Outcome> {
  const url = new URL(path, gitHubApi);
  if (url.origin !== gitHubApi) {
    throw new Error(`GitHub: refusing to send the token to ${url.origin}.`);
  }
  const kept = options.etags.get(url.href);
  let response: Awaited<ReturnType<ReadFetch>>;
  try {
    response = await options.fetch(url.href, {
      method: "GET",
      headers: {
        ...baseHeaders,
        authorization: `Bearer ${options.token}`,
        ...(kept === undefined ? {} : { "if-none-match": kept.etag }),
      },
    });
  } catch (error) {
    if (kept !== undefined && unchangedAnswer(error)) {
      return { status: 304, value: kept.body };
    }
    throw error;
  }
  if (response.status === 304 && kept !== undefined) {
    return { status: 304, value: kept.body };
  }
  if (!response.ok) {
    const reason = await messageOf(response);
    const error = new Error(`GitHub: GET ${url.pathname} answered ${response.status}${reason}.`);
    return { status: response.status, error, retryAfter: headerNumber(response, "retry-after") };
  }
  const body: unknown = await response.json();
  const etag = response.headers?.get("etag");
  if (typeof etag === "string" && etag !== "") {
    options.etags.set(url.href, { etag, body });
  }
  return { status: response.status, value: body };
}

/**
 * The pool an answer counts against: GitHub names it in
 * `x-ratelimit-resource`; without that, the address decides.
 */
function poolOf(url: string, response: Awaited<ReturnType<ReadFetch>>): Pool {
  const resource = response.headers?.get("x-ratelimit-resource");
  if (resource === "graphql") {
    return "graphql";
  }
  if (typeof resource === "string" && resource !== "") {
    return "rest";
  }
  return new URL(url).pathname === "/graphql" ? "graphql" : "rest";
}

/** Counts requests and keeps the lowest remaining limit GitHub named per pool, with its reset. */
function limitTracker() {
  const byPool: Record<Pool, number> = { rest: 0, graphql: 0 };
  const limits: Record<Pool, PoolLimit> = { rest: unknownLimit, graphql: unknownLimit };
  const note = (pool: Pool, left: number | null, reset: string | null) => {
    const kept = limits[pool];
    if (left !== null && (kept.remaining === null || left <= kept.remaining)) {
      limits[pool] = { remaining: left, resetAt: reset ?? kept.resetAt };
    }
  };
  return {
    note,
    /** Counts an answer GitHub charged for and reads its rate-limit headers. */
    count(url: string, response: Awaited<ReturnType<ReadFetch>>, charged: boolean) {
      const pool = poolOf(url, response);
      byPool[pool] += charged ? 1 : 0;
      const reset = headerNumber(response, "x-ratelimit-reset");
      note(
        pool,
        headerNumber(response, "x-ratelimit-remaining"),
        reset === null ? null : new Date(reset * 1000).toISOString(),
      );
    },
    calls: (): PassCalls => ({
      calls: byPool.rest + byPool.graphql,
      byPool: { ...byPool },
      rest: limits.rest,
      graphql: limits.graphql,
    }),
  };
}

const secondaryLimit = /secondary rate limit/i;

/** GitHub's primary limit in words, for a 403 that comes without `x-ratelimit-remaining: 0`. */
const primaryLimit = /rate limit exceeded/i;

/** GitHub's GraphQL answer over the limit: 200 with a `RATE_LIMITED` error, "API rate limit exceeded …". */
const graphqlLimit = /\brate limit\b/i;

/**
 * A GraphQL query answered 200 with a rate-limit error, refused until its
 * `retry-after` (a secondary limit) or else the pool's reset; else undefined.
 */
function graphqlRefusal(outcome: Outcome, pool: PoolLimit, now: number): ReadRefused | undefined {
  if (outcome.status !== 200 || !graphqlLimit.test(outcome.error?.message ?? "")) {
    return undefined;
  }
  const refused = new ReadRefused("GitHub's GraphQL limit for the read token is used up.");
  const retryAfter = outcome.retryAfter ?? null;
  refused.notBefore = retryAfter === null ? (pool.resetAt ?? undefined) : retryAt(now, retryAfter);
  return refused;
}

/**
 * Why GitHub refused a read for its limits, or undefined for another
 * failure: a 429, a 403 once the pool is used up or saying "rate limit
 * exceeded", GitHub's secondary
 * limit (a 403 with `retry-after` or that message), or a GraphQL query
 * answered 200 with a rate-limit error.
 */
function limitRefusal(outcome: Outcome, pool: PoolLimit, now: number): ReadRefused | undefined {
  const { status, error } = outcome;
  if (status === 200) {
    return graphqlRefusal(outcome, pool, now);
  }
  if (status !== 403 && status !== 429) {
    return undefined;
  }
  const retryAfter = outcome.retryAfter ?? null;
  let refused: ReadRefused;
  if (secondaryLimit.test(error?.message ?? "") || retryAfter !== null) {
    refused = new ReadRefused("GitHub's secondary rate limit refused the read token.");
  } else if (status === 429 || pool.remaining === 0 || primaryLimit.test(error?.message ?? "")) {
    const until = pool.resetAt === null ? "" : ` until ${pool.resetAt.slice(11, 16)} UTC`;
    refused = new ReadRefused(`GitHub's limit for the read token is used up${until}.`);
  } else {
    return undefined;
  }
  refused.notBefore = retryAfter === null ? (pool.resetAt ?? undefined) : retryAt(now, retryAfter);
  return refused;
}

/** Starts a pass: reads the token once, then reads GitHub with it. */
export async function passReader(options: {
  readonly fetch: ReadFetch;
  readonly token: () => Promise<string>;
  readonly etags: EtagCache;
}): Promise<PassReader> {
  let token = await options.token();
  let reread = false;
  const limits = limitTracker();
  const metered: ReadFetch = async (url, init) => {
    const response = await options.fetch(url, init);
    limits.count(url, response, response.status !== 304);
    return response;
  };

  const settle = async (pool: Pool, read: () => Promise<Outcome>): Promise<unknown> => {
    const outcome = await read();
    if (outcome.error === undefined) {
      return outcome.value;
    }
    const refused = limitRefusal(outcome, limits.calls()[pool], Date.now());
    if (refused !== undefined) {
      throw refused;
    }
    if (outcome.status !== 401) {
      throw outcome.error;
    }
    if (reread) {
      throw new ReadRefused("GitHub refused the read token again after it was read anew.");
    }
    reread = true;
    token = await options.token();
    return await settle(pool, read);
  };

  const get: GitHubGet = (path) =>
    settle("rest", () => getOnce({ fetch: metered, token, etags: options.etags }, path));

  const query: GitHubQuery = (document, variables) =>
    settle("graphql", async () => {
      let status = 0;
      let retryAfter: number | null = null;
      const reader = gitHubQueryReader({
        fetch: async (url, init) => {
          const response = await metered(url, init);
          status = response.status;
          retryAfter = headerNumber(response, "retry-after");
          return response;
        },
        token,
      });
      try {
        const data = await reader(document, variables);
        const rateLimit = (data as { rateLimit?: { remaining?: unknown; resetAt?: unknown } })
          .rateLimit;
        if (typeof rateLimit?.remaining === "number") {
          limits.note(
            "graphql",
            rateLimit.remaining,
            typeof rateLimit.resetAt === "string" ? rateLimit.resetAt : null,
          );
        }
        return { status, value: data };
      } catch (error) {
        return { status, error: error as Error, retryAfter };
      }
    });

  return { get, query, calls: limits.calls };
}

/** Counts the writes the queue client sends, with the lowest remaining limit GitHub named per pool. */
export function meteredWrites<F extends ReadFetch>(fetch: F) {
  const limits = limitTracker();
  const counted = (async (url, init) => {
    const response = await fetch(url, init);
    limits.count(url, response, true);
    return response;
  }) as F;
  return { fetch: counted, calls: limits.calls };
}
