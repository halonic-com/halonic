import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import { type Fetch, gitHubReader } from "../pr-watcher/github.ts";
import { gitHubQueryReader } from "../snapshot/graphql.ts";
import { defaultBudget, noCalls, type PassCalls, passBudget, retryAt } from "./budget.ts";
import {
  capacityAnswers,
  graphqlAnswer,
  merger,
  prometheusUrl,
  pullNode,
  repo,
  restAnswers,
  restKey,
  statusUrl,
} from "./facts.test-helper.ts";
import { type FactsCaches, factsCaches, readMergeFacts } from "./facts.ts";
import { boundedCache } from "./facts-cache.ts";
import { factsPageSize } from "./facts-query.ts";
import { cachedGet, type GetCache } from "./facts-requests.ts";
import { headOf, now } from "./merge-control.test-helper.ts";

/** 30 open pull requests, all green and approved, answered a page at a time. */
const thirty = Array.from({ length: 30 }, (_, index) => pullNode(200 + index));

function pullsPage(after: string | null) {
  const start = after === null ? 0 : Number(after);
  const end = start + factsPageSize;
  const base = graphqlAnswer("MergeFactsPulls") as { repository: Record<string, unknown> };
  return {
    ...base,
    repository: {
      ...base.repository,
      pullRequests: {
        pageInfo: { hasNextPage: end < thirty.length, endCursor: String(end) },
        nodes: thirty.slice(start, end),
      },
    },
  };
}

/** A facts reader over the 30 pull requests, recording what GitHub received. */
function thirtyPulls(caches: FactsCaches = factsCaches()) {
  const sent: { method: string; url: string; document?: string }[] = [];
  const rest = restAnswers();
  const fetch: Fetch = async (url, init) => {
    const parsed = new URL(url);
    if (parsed.pathname === "/graphql") {
      const { query, variables } = JSON.parse(init.body ?? "{}") as {
        query: string;
        variables: { after?: string | null };
      };
      sent.push({ method: "POST", url, document: query });
      const data = query.includes("MergeFactsPulls")
        ? pullsPage(variables.after ?? null)
        : graphqlAnswer(query);
      return { ok: true, status: 200, json: async () => ({ data }) };
    }
    sent.push({ method: "GET", url });
    const body = rest[restKey(parsed)];
    return body === undefined
      ? { ok: false, status: 404, json: async () => ({ message: "Not Found" }) }
      : { ok: true, status: 200, json: async () => body };
  };
  const lines: string[] = [];
  const capacity = capacityAnswers();
  const deps = {
    query: gitHubQueryReader({ fetch, token: "placeholder-read-token" }),
    get: gitHubReader({ fetch, token: "placeholder-read-token" }),
    plainGet: async (url: string) => capacity[url.split("?")[0] ?? ""],
    tasks: async () => [],
    settings: {
      repo,
      mergerLogin: merger,
      capacity: { statusUrl, prometheusUrl, queueLabel: "large" },
    },
    caches,
    log: (line: string) => lines.push(line),
  };
  return { deps, sent, lines };
}

verifies("paperclip.merge-control-api-budget", () => {
  test("a pass over 30 pull requests reads them in one snapshot, with no read per pull request", async () => {
    const { deps, sent } = thirtyPulls();
    const { snapshot } = await readMergeFacts(deps, now);
    expect(snapshot.open?.map((pull) => pull.number)).toEqual(thirty.map((pull) => pull.number));
    const pages = sent.filter((request) => request.document?.includes("MergeFactsPulls"));
    expect(pages).toHaveLength(thirty.length / factsPageSize);
    const perPull = sent.filter((request) =>
      thirty.some(
        (pull) =>
          request.url.includes(`/pulls/${pull.number}`) ||
          request.url.includes(`/issues/${pull.number}/`) ||
          request.url.includes(headOf(pull.number)),
      ),
    );
    expect(perPull).toEqual([]);
  });

  test("a second read of the same GET within 90 s comes from the cache and isn't counted", async () => {
    const caches = factsCaches();
    const first = thirtyPulls(caches);
    await readMergeFacts(first.deps, now);
    const firstGets = first.sent.filter((request) => request.method === "GET");
    expect(firstGets.length).toBeGreaterThan(0);

    const second = thirtyPulls(caches);
    await readMergeFacts(second.deps, new Date(now.getTime() + 60_000));
    expect(second.sent.filter((request) => request.method === "GET")).toEqual([]);
    expect(second.lines.at(-1)).toMatch(/^GitHub requests this pass: 0 REST GETs, \d+ GraphQL/);

    const third = thirtyPulls(caches);
    await readMergeFacts(third.deps, new Date(now.getTime() + 91_000));
    // Past 90 s the lists are asked again; a finished run's jobs stay in the reader's own caches.
    expect(third.sent.filter((request) => request.method === "GET").length).toBeGreaterThan(0);
  });

  test("lean, it skips the Merger's writes and the red fast-track run's log", async () => {
    const { deps } = thirtyPulls();
    const { snapshot, observed } = await readMergeFacts(deps, now, { lean: true });
    expect(observed).toEqual([]);
    expect(snapshot.pulls.every((pull) => pull.ciOkRun === null)).toBe(true);
  });
});

verifies("paperclip.merge-control-api-budget", () => {
  const limit = (remaining: number, resetAt: string) => ({ remaining, resetAt });
  const calls = (count: number, rest: number | null, graphql: number | null = null): PassCalls => ({
    calls: count,
    rest: rest === null ? noCalls.rest : limit(rest, "2026-11-24T12:41:00Z"),
    graphql: graphql === null ? noCalls.graphql : limit(graphql, "2026-11-24T12:50:00Z"),
  });
  const plenty = calls(40, 14_000, 4_800);

  test("the summary names each token's calls this pass, what is left of each pool and when it resets", () => {
    const result = passBudget(
      undefined,
      { read: plenty, write: calls(3, null) },
      defaultBudget,
      now,
    );
    expect(result.degraded).toBe(false);
    expect(result.summary).toBe(
      "GitHub budget: reads 40 this pass, REST 11960 of 12000/h left, resets 12:41 UTC, GraphQL 4800 of 12000/h left, resets 12:50 UTC; writes 3 this pass, REST 3497 of 3500/h left, resets 13:00 UTC, GraphQL 3497 of 3500/h left, resets 13:00 UTC",
    );
    expect(result.stored.skipUntil).toBeNull();
  });

  test("with the remaining read budget under its threshold the pass degrades and waits, without throwing", () => {
    const result = passBudget(
      undefined,
      { read: calls(10, 600, 4_800), write: plenty },
      defaultBudget,
      now,
    );
    expect(result.degraded).toBe(true);
    expect(result.summary).toContain("reads 10 this pass, REST 600 of 12000/h left");
    expect(result.summary).toContain("degraded (reads REST low), next pass after 12:05 UTC");
    expect(result.stored.skipUntil).toBe("2026-11-24T12:05:00.000Z");
  });

  test("REST and GraphQL are separate pools: one low leaves the other's count alone", () => {
    const restLow = passBudget(
      undefined,
      { read: calls(5, 600, 4_800), write: noCalls },
      defaultBudget,
      now,
    );
    expect(restLow.summary).toContain("REST 600 of 12000/h left");
    expect(restLow.summary).toContain("GraphQL 4800 of 12000/h left");
    expect(restLow.summary).toContain("degraded (reads REST low)");

    const graphqlLow = passBudget(
      undefined,
      { read: calls(5, 14_000, 300), write: noCalls },
      defaultBudget,
      now,
    );
    expect(graphqlLow.summary).toContain("REST 11995 of 12000/h left");
    expect(graphqlLow.summary).toContain("degraded (reads GraphQL low)");
  });

  test("a pool GitHub named nothing for keeps the safe side: every call this hour counts against it", () => {
    const later = passBudget(
      undefined,
      { read: calls(11_500, 14_000), write: noCalls },
      defaultBudget,
      now,
    );
    expect(later.summary).toContain("REST 500 of 12000/h left");
    expect(later.summary).toContain("GraphQL 500 of 12000/h left");
    expect(later.summary).toContain("degraded (reads REST and GraphQL low)");
  });

  test("a stored hour from before the split counts both pools as unknown", () => {
    const old = { hour: "2026-11-24T12", calls: 100, githubRemaining: 50, resetAt: null };
    const stored = { read: old, write: old, skipUntil: null };
    const result = passBudget(stored, { read: noCalls, write: noCalls }, defaultBudget, now);
    expect(result.summary).toContain("reads 0 this pass, REST 11900 of 12000/h left");
    expect(result.degraded).toBe(false);
  });

  test("a forced pass waits for GitHub's retry-after when it is later than the degraded interval", () => {
    const forced = { why: "secondary limit", notBefore: "2026-11-24T12:09:00.000Z" };
    const result = passBudget(
      undefined,
      { read: noCalls, write: noCalls },
      defaultBudget,
      now,
      forced,
    );
    expect(result.stored.skipUntil).toBe("2026-11-24T12:09:00.000Z");
    expect(result.summary).toContain("degraded (secondary limit), next pass after 12:09 UTC");
  });

  test("a forced pass never waits longer than the cap, whatever GitHub's retry-after says", () => {
    const forced = { why: "secondary limit", notBefore: "2026-11-25T12:00:00.000Z" };
    const result = passBudget(
      undefined,
      { read: noCalls, write: noCalls },
      defaultBudget,
      now,
      forced,
    );
    expect(result.stored.skipUntil).toBe("2026-11-24T13:00:00.000Z");
  });

  test("the own hourly budget counts each pool's calls apart: many GraphQL calls leave REST alone", () => {
    const graphqlBusy = { ...calls(11_500, 14_000, 4_800), byPool: { rest: 100, graphql: 11_400 } };
    const result = passBudget(undefined, { read: graphqlBusy, write: noCalls }, defaultBudget, now);
    expect(result.summary).toContain("REST 11900 of 12000/h left");
    expect(result.summary).toContain("GraphQL 600 of 12000/h left");
    expect(result.summary).toContain("degraded (reads GraphQL low)");

    const next = passBudget(
      result.stored,
      { read: { ...calls(10, null), byPool: { rest: 10, graphql: 0 } }, write: noCalls },
      defaultBudget,
      now,
    );
    expect(next.stored.read.byPool).toEqual({ rest: 110, graphql: 11_400 });
  });

  test("a stored hour without the split by pool keeps counting every call against each pool", () => {
    const old = { hour: "2026-11-24T12", calls: 11_500 };
    const stored = { read: old, write: old, skipUntil: null };
    const result = passBudget(stored, { read: noCalls, write: noCalls }, defaultBudget, now);
    expect(result.summary).toContain("REST 500 of 12000/h left, resets 13:00 UTC, GraphQL 500");
    expect(result.stored.read.byPool).toBeUndefined();
  });

  test("each token has its own budget, and the hour's count starts again in a new hour", () => {
    const busy = calls(3_200, null);
    const write = passBudget(undefined, { read: plenty, write: busy }, defaultBudget, now);
    expect(write.degraded).toBe(true);
    expect(write.summary).toContain("writes 3200 this pass, REST 300 of 3500/h left");
    expect(write.summary).toContain("degraded (writes REST and GraphQL low)");

    const nextHour = new Date(now.getTime() + 60 * 60_000);
    const quiet = calls(1, null);
    const later = passBudget(write.stored, { read: quiet, write: quiet }, defaultBudget, nextHour);
    expect(later.degraded).toBe(false);
    expect(later.stored.write.calls).toBe(1);
  });
});

verifies("paperclip.merge-control-reader-rules", () => {
  test("GitHub GET cached for 90 s", async () => {
    const cache: GetCache = boundedCache();
    const paths: string[] = [];
    const get = async (path: string) => {
      paths.push(path);
      return paths.length;
    };
    const at = (seconds: number) => cachedGet(get, cache, new Date(now.getTime() + seconds * 1000));
    expect(await at(0)("/repos/acme/app/actions/runs")).toBe(1);
    expect(await at(89)("/repos/acme/app/actions/runs")).toBe(1);
    expect(await at(90)("/repos/acme/app/actions/runs")).toBe(2);
    expect(paths).toHaveLength(2);
  });
});

verifies("paperclip.merge-control-github-limits", () => {
  test("a token may make its budget once per pool in an hour: up to twice the setting", () => {
    const both = { ...noCalls, calls: 11_000, byPool: { rest: 5_500, graphql: 5_500 } };
    const result = passBudget(undefined, { read: both, write: noCalls }, defaultBudget, now);
    expect(result.summary).toContain("REST 6500 of 12000/h left");
    expect(result.summary).toContain("GraphQL 6500 of 12000/h left");
    expect(result.degraded).toBe(false);
  });

  test("a retry-after is kept between now and 60 minutes ahead", () => {
    const at = now.getTime();
    expect(retryAt(at, 30)).toBe("2026-11-24T12:00:30.000Z");
    expect(retryAt(at, 1e300)).toBe("2026-11-24T13:00:00.000Z");
    expect(retryAt(at, -5)).toBe("2026-11-24T12:00:00.000Z");
  });
});
