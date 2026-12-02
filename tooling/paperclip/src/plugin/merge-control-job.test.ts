import { verifies } from "@halonicjs/testing-spec";
import { expect, test, vi } from "vitest";
import {
  ago,
  check,
  entry,
  greenChecks,
  headOf,
  now,
  pull,
  snapshot,
} from "../merge-control/merge-control.test-helper.ts";
import { ReadRefused } from "../merge-control/read-client.ts";
import type { ObservedAction } from "../merge-control/shadow.ts";
import type { MergeSnapshot } from "../merge-control/snapshot.ts";
import { emptyMergeState } from "../merge-control/state.ts";
import {
  type MergeControlApi,
  mergeControlPass,
  readMergeControlSettings,
  rulesOf,
} from "./merge-control-job.ts";
import { mergeControlNamespace, passLock } from "./merge-control-lock.ts";
import { withRequiredSettings } from "./required-settings.test-helper.ts";

const companyId = "company-1";

/**
 * A pass with something to do of each kind the write client sends: #3 to
 * fill, #2 queued with a conflict to take out, a cancelled `ci-ok` to rerun.
 */
function busyPass(): MergeSnapshot {
  return snapshot({
    pulls: [
      pull(2, { mergeable: "CONFLICTING" }),
      pull(3),
      pull(4, {
        checks: [...greenChecks().slice(1), check("ci-ok", "CI", { conclusion: "cancelled" })],
      }),
    ],
    queue: [entry(2, 1)],
  });
}

function fakeContext(given: Record<string, unknown>, failing: RegExp = /^$/, failStatus = 502) {
  const config = withRequiredSettings(given);
  const stored = new Map<string, unknown>();
  const fetch = vi.fn(async (url: string) => {
    const status = failing.test(url) ? failStatus : 200;
    return { ok: status === 200, status, json: async () => ({ data: {} }) };
  });
  const resolve = vi.fn(async () => "ghs_queue_token_for_tests");
  const createComment = vi.fn(async () => ({}));
  const lines: string[] = [];
  const state = {
    get: async (key: { stateKey: string }) => stored.get(key.stateKey) ?? null,
    set: async (key: { stateKey: string }, value: unknown) => {
      stored.set(key.stateKey, value);
    },
  };
  const ctx = {
    config: { get: async () => config },
    secrets: { resolve },
    http: { fetch },
    issues: { createComment, listComments: async () => [] },
    logger: { info: (line: string) => lines.push(line), error: (line: string) => lines.push(line) },
  } as unknown as MergeControlApi;
  const lock = passLock(state as never);
  return { ctx, lock, stored, fetch, resolve, createComment, lines };
}

const token = { type: "secret_ref", secretId: "secret-1" };

/** How often the queue token was resolved; the reader token's checks don't count. */
function queueResolves(resolve: { mock: { calls: unknown[][] } }): number {
  return resolve.mock.calls.filter(
    (call) => (call[0] as { secretId?: string }).secretId === "secret-1",
  ).length;
}

verifies("paperclip.merge-control-shadow", () => {
  test("shadow mode over a busy pass sends no write and never resolves the queue token", async () => {
    const fake = fakeContext({ mergeControl: { mode: "shadow" }, mergeQueueToken: token });
    await mergeControlPass(fake.ctx, fake.lock, companyId, now, async () => ({
      snapshot: busyPass(),
      observed: [],
    }));
    expect(fake.lines.filter((line) => line.endsWith(": shadow")).length).toBeGreaterThanOrEqual(3);
    expect(fake.fetch).not.toHaveBeenCalled();
    expect(queueResolves(fake.resolve)).toBe(0);
  });

  test("the daily diff lists a differing action with its cost, once the day is over", async () => {
    const fake = fakeContext({
      mergeControl: { mode: "shadow", diffTask: "task-17700", mergerLogin: "acme-queue" },
      mergeQueueToken: token,
    });
    const queued = Array.from({ length: 9 }, (_, index) => pull(10 + index));
    const fast = pull(30, {
      labels: ["built-on:paperclip", "fast-track"],
      fastTrackBy: "acme-queue",
    });
    const facts = snapshot({
      pulls: [...queued, fast],
      queue: queued.map((each, index) => entry(each.number, index + 1)),
    });
    // The Merger queued #30 without a jump.
    const observed: ObservedAction[] = [
      { kind: "enqueue", number: 30, jump: false, at: ago(1) },
      { kind: "cancel-run", runId: 777, at: ago(2) },
    ];
    await mergeControlPass(fake.ctx, fake.lock, companyId, now, async () => ({
      snapshot: facts,
      observed,
    }));
    expect(fake.createComment).not.toHaveBeenCalled();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60_000);
    await mergeControlPass(fake.ctx, fake.lock, companyId, tomorrow, async () => ({
      snapshot: snapshot(),
      observed: [],
    }));
    expect(fake.createComment).toHaveBeenCalledTimes(1);
    const [task, text] = fake.createComment.mock.calls[0] as unknown as [string, string];
    expect(task).toBe("task-17700");
    expect(text).toContain("Merge control shadow diff for 2026-11-24 (UTC): 1 passes");
    expect(text).toContain(
      "- 12:00 enqueue #30 (merge control: jump, Merger: no jump) (cancels 9 groups, 2160 runner-minutes)",
    );
    expect(text).toContain("**Only the Merger did** (1)\n- 11:58 cancel-run run 777");
    expect(fake.fetch).not.toHaveBeenCalled();
  });

  test("off, the default, reads no facts and keeps nothing", async () => {
    const fake = fakeContext({ mergeQueueToken: token });
    const read = vi.fn();
    await mergeControlPass(fake.ctx, fake.lock, companyId, now, read);
    expect(read).not.toHaveBeenCalled();
    expect(readMergeControlSettings({ mergeControl: { mode: "ACT" } }).mode).toBe("off");
  });
});

verifies("paperclip.merge-control-write-scope", () => {
  test("act mode sends the pass's writes, resolving the token at each one", async () => {
    const fake = fakeContext({ mergeControl: { mode: "act" }, mergeQueueToken: token });
    await mergeControlPass(fake.ctx, fake.lock, companyId, now, async () => ({
      snapshot: busyPass(),
      observed: [],
    }));
    const sent = fake.fetch.mock.calls.length;
    expect(sent).toBeGreaterThanOrEqual(3);
    // Once at the start, to check the setting is readable (HAL-18132), then once per write.
    expect(queueResolves(fake.resolve)).toBe(sent + 1);
    expect(fake.lines.join("\n")).not.toContain("ghs_queue_token_for_tests");
  });

  test("act mode without a queue token runs no pass and names the setting", async () => {
    const fake = fakeContext({ mergeControl: { mode: "act" } });
    const read = vi.fn(async () => ({ snapshot: busyPass(), observed: [] }));
    const result = await mergeControlPass(fake.ctx, fake.lock, "company-no-queue-token", now, read);
    expect(result?.summary).toContain("not configured: mergeQueueToken");
    expect(read).not.toHaveBeenCalled();
    expect(fake.fetch).not.toHaveBeenCalled();
  });
});

verifies("paperclip.merge-control-failed-writes", () => {
  const reruns = (fake: ReturnType<typeof fakeContext>) =>
    fake.fetch.mock.calls.filter(([url]) => url.endsWith("/rerun")).length;
  const twoPasses = async (fake: ReturnType<typeof fakeContext>) => {
    for (const at of [now, new Date(now.getTime() + 60_000)]) {
      await mergeControlPass(fake.ctx, fake.lock, companyId, at, async () => ({
        snapshot: busyPass(),
        observed: [],
      }));
    }
  };

  test("a rerun whose write failed is sent again on the next pass", async () => {
    const fake = fakeContext({ mergeControl: { mode: "act" }, mergeQueueToken: token }, /\/rerun$/);
    await twoPasses(fake);
    expect(reruns(fake)).toBe(2);
    expect(fake.lines.some((line) => line.includes("rerun run") && line.includes("failed"))).toBe(
      true,
    );
  });

  test("a rerun that went out isn't sent again on the next pass", async () => {
    const fake = fakeContext({ mergeControl: { mode: "act" }, mergeQueueToken: token });
    await twoPasses(fake);
    expect(reruns(fake)).toBe(1);
  });

  test("GitHub's limit on a write stops the pass's writes and degrades it, without throwing", async () => {
    const config = { mergeControl: { mode: "act" }, mergeQueueToken: token };
    const fake = fakeContext(config, /./, 429);
    const result = await mergeControlPass(fake.ctx, fake.lock, companyId, now, async () => ({
      snapshot: busyPass(),
      observed: [],
    }));
    expect(fake.fetch).toHaveBeenCalledTimes(1);
    expect(result?.degraded).toBe(true);
    expect(result?.summary).toContain("degraded (GitHub's limit refused a write)");
  });
});

verifies("paperclip.merge-control-pass-lock", () => {
  test("a pass writes its state through the pass lock, and the plain state client is refused", async () => {
    const fake = fakeContext({ mergeControl: { mode: "shadow" } });
    let release: () => void = () => {};
    const held = fake.lock.run(
      companyId,
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const read = vi.fn(async () => ({ snapshot: busyPass(), observed: [] }));
    const pass = mergeControlPass(fake.ctx, fake.lock, companyId, now, read);
    await new Promise((resolve) => setTimeout(resolve, 10));
    // The lock is held elsewhere: the pass hasn't loaded, read or written yet.
    expect(read).not.toHaveBeenCalled();
    expect(fake.stored.has("pass")).toBe(false);
    release();
    await held;
    await pass;
    expect(fake.stored.get("pass")).toMatchObject({ version: 1 });
    const key = {
      scopeKind: "company",
      scopeId: companyId,
      namespace: mergeControlNamespace,
      stateKey: "pass",
    } as const;
    await expect(fake.lock.state.set(key, { version: 1 })).rejects.toThrow(
      "Merge control: its state is written only under the pass lock.",
    );
  });
});

verifies("paperclip.merge-control-api-budget", () => {
  const minutesLater = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

  const reads = (calls: number, rest: number | null, graphql: number | null) => ({
    calls,
    rest: { remaining: rest, resetAt: rest === null ? null : "2026-11-24T12:41:00Z" },
    graphql: { remaining: graphql, resetAt: graphql === null ? null : "2026-11-24T12:50:00Z" },
  });

  test("a pass that leaves the read budget low degrades, waits, then reads lean, without throwing", async () => {
    const fake = fakeContext({ mergeControl: { mode: "shadow" } });
    const read = vi.fn(async () => ({
      snapshot: busyPass(),
      observed: [],
      reads: reads(10, 500, 4_000),
    }));
    const first = await mergeControlPass(fake.ctx, fake.lock, companyId, now, read);
    expect(first?.degraded).toBe(true);
    expect(first?.summary).toContain(
      "reads 10 this pass, REST 500 of 12000/h left, resets 12:41 UTC, GraphQL 4000 of 12000/h left, resets 12:50 UTC",
    );
    expect(fake.lines).toContain(`Merge control: ${first?.summary}`);

    const waiting = await mergeControlPass(fake.ctx, fake.lock, companyId, minutesLater(1), read);
    expect(waiting).toEqual({
      degraded: true,
      summary: "GitHub budget: degraded, this pass waits until 12:05 UTC",
    });
    expect(read).toHaveBeenCalledTimes(1);

    await mergeControlPass(fake.ctx, fake.lock, companyId, minutesLater(6), read);
    expect(read).toHaveBeenLastCalledWith(companyId, minutesLater(6), { lean: true });
  });

  test("REST low with GraphQL high skips only the REST reads; GraphQL low alone keeps them", async () => {
    const restLow = fakeContext({ mergeControl: { mode: "shadow" } });
    const restRead = vi.fn(async () => ({
      snapshot: busyPass(),
      observed: [],
      reads: reads(10, 500, 4_800),
    }));
    const first = await mergeControlPass(restLow.ctx, restLow.lock, companyId, now, restRead);
    expect(first?.summary).toContain("REST 500 of 12000/h left");
    expect(first?.summary).toContain("GraphQL 4800 of 12000/h left");
    await mergeControlPass(restLow.ctx, restLow.lock, companyId, minutesLater(6), restRead);
    expect(restRead).toHaveBeenLastCalledWith(companyId, minutesLater(6), { lean: true });

    const graphqlLow = fakeContext({ mergeControl: { mode: "shadow" } });
    const graphqlRead = vi.fn(async () => ({
      snapshot: busyPass(),
      observed: [],
      reads: reads(10, 11_000, 300),
    }));
    const second = await mergeControlPass(
      graphqlLow.ctx,
      graphqlLow.lock,
      companyId,
      now,
      graphqlRead,
    );
    expect(second?.summary).toContain("degraded (reads GraphQL low)");
    await mergeControlPass(
      graphqlLow.ctx,
      graphqlLow.lock,
      companyId,
      minutesLater(6),
      graphqlRead,
    );
    expect(graphqlRead).toHaveBeenLastCalledWith(companyId, minutesLater(6), { lean: false });
  });

  test("GitHub's secondary limit on a read gives a degraded pass that waits for its retry-after", async () => {
    const fake = fakeContext({ mergeControl: { mode: "shadow" } });
    const refused = new ReadRefused("GitHub's secondary rate limit refused the read token.");
    refused.calls = reads(4, null, null);
    refused.notBefore = "2026-11-24T12:08:00.000Z";
    const result = await mergeControlPass(fake.ctx, fake.lock, companyId, now, async () => {
      throw refused;
    });
    expect(result).toEqual({
      degraded: true,
      summary: expect.stringContaining(
        "degraded (GitHub's secondary rate limit refused the read token), next pass after 12:08 UTC",
      ),
    });
  });

  test("a read the reader refuses gives a degraded pass, not a thrown one", async () => {
    const fake = fakeContext({ mergeControl: { mode: "shadow" } });
    const refused = new ReadRefused("GitHub refused the read token again after it was read anew.");
    refused.calls = reads(2, null, null);
    const result = await mergeControlPass(fake.ctx, fake.lock, companyId, now, async () => {
      throw refused;
    });
    expect(result?.degraded).toBe(true);
    expect(result?.summary).toContain("reads 2 this pass");
    expect(result?.summary).toContain("degraded (GitHub refused the read token again");
  });

  test("act mode counts its writes apart from the reads, and the write token reads nothing", async () => {
    const fake = fakeContext({ mergeControl: { mode: "act" }, mergeQueueToken: token });
    const result = await mergeControlPass(fake.ctx, fake.lock, companyId, now, async () => ({
      snapshot: busyPass(),
      observed: [],
      reads: reads(7, null, null),
    }));
    const writes = fake.fetch.mock.calls.length;
    expect(writes).toBeGreaterThanOrEqual(3);
    expect(result?.summary).toContain("reads 7 this pass");
    expect(result?.summary).toContain(`writes ${writes} this pass`);
    expect(result?.summary).not.toContain("ghs_queue_token_for_tests");
    for (const [, init] of fake.fetch.mock.calls as unknown as [string, { method: string }][]) {
      expect(init.method).toBe("POST");
    }
  });
});

verifies("paperclip.merge-control-fast-track", () => {
  test("only the board's queue login fast-tracks, never the account every agent posts as", () => {
    expect(rulesOf({ mergeControl: { mergerLogin: "acme-queue" } }).fastTrackLabellers).toEqual([
      "acme-queue",
    ]);
    expect(rulesOf({}).fastTrackLabellers).toEqual([]);
  });
});

verifies("paperclip.merge-control-github-writes-once", () => {
  test("the queue login whose comment markers count is the board's `mergerLogin`", () => {
    expect(rulesOf({ mergeControl: { mergerLogin: "acme-queue" } }).queueLogin).toBe("acme-queue");
    expect(rulesOf({}).queueLogin).toBe("");
  });

  test("an act pass logs REOPEN_DUE_DROPPED for a due reopen GitHub refuses itself, and drops it", async () => {
    const fake = fakeContext(
      { mergeControl: { mode: "act" }, mergeQueueToken: token },
      /graphql/,
      422,
    );
    const due = { "5": { pullId: "PR_5", head: headOf(5), at: ago(5) } };
    fake.stored.set("pass", {
      version: 1,
      state: { ...emptyMergeState, reopenDue: due },
      shadow: null,
    });
    await mergeControlPass(fake.ctx, fake.lock, companyId, now, async () => ({
      snapshot: snapshot({ pulls: [] }),
      observed: [],
    }));
    expect(fake.lines).toContain("Merge control: REOPEN_DUE_DROPPED #5: GitHub refused the reopen");
    const saved = fake.stored.get("pass") as { state: { reopenDue: object } };
    expect(saved.state.reopenDue).toEqual({});
  });
});
