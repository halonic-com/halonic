import { verifies } from "@halonicjs/testing-spec";
import { expect, test } from "vitest";
import {
  ago,
  entry,
  headOf,
  now,
  pull,
  snapshot,
} from "../merge-control/merge-control.test-helper.ts";
import type { GroupRun, MergeSnapshot } from "../merge-control/snapshot.ts";
import { emptyMergeState } from "../merge-control/state.ts";
import { type MergeControlApi, mergeControlPass } from "./merge-control-job.ts";
import { passLock } from "./merge-control-lock.ts";
import { withRequiredSettings } from "./required-settings.test-helper.ts";

const companyId = "company-1";

/** Plugin state as Paperclip's database keeps it: JSON, across worker restarts. */
function database() {
  const rows = new Map<string, string>();
  return {
    get: async (key: { stateKey: string }) => {
      const row = rows.get(key.stateKey);
      return row === undefined ? null : JSON.parse(row);
    },
    set: async (key: { stateKey: string }, value: unknown) => {
      rows.set(key.stateKey, JSON.stringify(value));
    },
  };
}

/** A fresh worker: its own pass lock and nothing in memory, over the same database. */
function worker(
  db: ReturnType<typeof database>,
  settings: Record<string, unknown> = { mode: "shadow" },
  issues: Record<string, unknown> = { createComment: async () => ({}) },
) {
  const lines: string[] = [];
  const ctx = {
    config: { get: async () => withRequiredSettings({ mergeControl: settings }) },
    secrets: { resolve: async () => "ghs_reader_token_for_tests" },
    http: { fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }) },
    issues,
    logger: { info: (line: string) => lines.push(line), error: () => undefined },
  } as unknown as MergeControlApi;
  return { ctx, lock: passLock(db as never), lines };
}

const failed: GroupRun = {
  id: 7005,
  conclusion: "failure",
  branch: `gh-readonly-queue/main/pr-5-${headOf(5)}`,
  url: "https://github.com/acme/tools/actions/runs/7005",
  createdAt: ago(20),
  failedJobs: [{ id: 1, name: "Leak guard", url: "u", failedSteps: ["Scan"] }],
};

async function enqueuesAt(
  db: ReturnType<typeof database>,
  at: Date,
  facts: MergeSnapshot,
  settings?: Record<string, unknown>,
): Promise<boolean> {
  const { ctx, lock } = worker(db, settings);
  await mergeControlPass(ctx, lock, companyId, at, async () => ({ snapshot: facts, observed: [] }));
  const stored = await db.get({ stateKey: "pass" });
  return Object.keys(stored.shadow.decided).includes("enqueue #5");
}

verifies("paperclip.merge-control-unjudged-hold", () => {
  test("a culprit hold survives a restart: a fresh worker over the stored state keeps the head out", async () => {
    const db = database();
    expect(await enqueuesAt(db, now, snapshot({ pulls: [pull(5)], groupRuns: [failed] }))).toBe(
      false,
    );
    const stored = await db.get({ stateKey: "pass" });
    expect(stored.state.failedHeads).toEqual({ "5": headOf(5) });

    // Two hours later, after a restart: the group is out of the culprit window and the caches are gone.
    const later = new Date(now.getTime() + 2 * 60 * 60_000);
    expect(await enqueuesAt(db, later, snapshot({ pulls: [pull(5)] }))).toBe(false);
    expect((await db.get({ stateKey: "pass" })).state.failedHeads).toEqual({ "5": headOf(5) });
  });

  test("a settings change between two passes keeps the culprit holds and cooldowns", async () => {
    const db = database();
    const cooldown = { head: headOf(6), ahead: [9], at: ago(5) };
    await db.set(
      { stateKey: "pass" },
      {
        version: 1,
        state: { ...emptyMergeState, failedHeads: { "5": headOf(5) }, cooldown: { "6": cooldown } },
        shadow: null,
      },
    );
    const facts = snapshot({ pulls: [pull(5), pull(6), pull(9)], queue: [entry(9, 1)] });
    expect(await enqueuesAt(db, now, facts)).toBe(false);
    // The board saves new settings (HAL-17912, 07:55): another login and diff task, same mode.
    const saved = { mode: "shadow", mergerLogin: "acme-merger", diffTask: "HAL-1" };
    const later = new Date(now.getTime() + 60_000);
    expect(await enqueuesAt(db, later, facts, saved)).toBe(false);
    const stored = await db.get({ stateKey: "pass" });
    expect(stored.state.failedHeads).toEqual({ "5": headOf(5) });
    expect(stored.state.cooldown).toEqual({ "6": cooldown });
    expect(stored.shadow.passes).toBe(2);
  });
});

verifies("paperclip.merge-control-restart", () => {
  test("after a restart that lost the state, a pull request already in the queue isn't enqueued again", async () => {
    // The last pass enqueued #5, then the worker restarted before it saved: the database has nothing.
    const db = database();
    const queued = snapshot({ pulls: [pull(5)], queue: [entry(5, 1)] });
    expect(await enqueuesAt(db, now, queued)).toBe(false);
    expect(await enqueuesAt(db, now, snapshot({ pulls: [pull(5)] }))).toBe(true);
  });

  test("a cold start over stored state logs the resume line once", async () => {
    const db = database();
    const facts = async () => ({ snapshot: snapshot({ pulls: [pull(5)] }), observed: [] });
    const first = worker(db);
    await mergeControlPass(first.ctx, first.lock, companyId, now, facts);
    await mergeControlPass(first.ctx, first.lock, companyId, now, facts);
    // A new install over an empty database has no last pass to resume from.
    expect(first.lines.filter((line) => line.includes("resumed after restart"))).toEqual([]);

    const restarted = worker(db);
    const later = new Date(now.getTime() + 6 * 60_000);
    await mergeControlPass(restarted.ctx, restarted.lock, companyId, later, facts);
    await mergeControlPass(restarted.ctx, restarted.lock, companyId, later, facts);
    expect(restarted.lines.filter((line) => line.includes("resumed after restart"))).toEqual([
      `Merge control: resumed after restart (last pass ${now.toISOString()})`,
    ]);
  });

  test("a first pass whose state read fails still lets the next one log the resume line", async () => {
    const db = database();
    const facts = async () => ({ snapshot: snapshot({ pulls: [pull(5)] }), observed: [] });
    const first = worker(db);
    await mergeControlPass(first.ctx, first.lock, companyId, now, facts);
    const restarted = worker(db);
    const later = new Date(now.getTime() + 6 * 60_000);
    // Paperclip still coming up: the restarted worker's first state read fails.
    const read = db.get;
    db.get = async () => {
      db.get = read;
      throw new Error("worker RPC host is not running");
    };
    await expect(
      mergeControlPass(restarted.ctx, restarted.lock, companyId, later, facts),
    ).rejects.toThrow("not running");
    await mergeControlPass(restarted.ctx, restarted.lock, companyId, later, facts);
    await mergeControlPass(restarted.ctx, restarted.lock, companyId, later, facts);
    expect(restarted.lines.filter((line) => line.includes("resumed after restart"))).toHaveLength(
      1,
    );
  });

  test("a shadow diff posted before a lost state save isn't posted again", async () => {
    const db = database();
    const posted: string[] = [];
    const issues = {
      createComment: async (_task: string, body: string) => posted.push(body),
      listComments: async () => posted.map((body) => ({ body })),
    };
    const settings = { mode: "shadow", diffTask: "HAL-1" };
    const facts = async () => ({ snapshot: snapshot({ pulls: [pull(5)] }), observed: [] });
    const first = worker(db, settings, issues);
    await mergeControlPass(first.ctx, first.lock, companyId, now, facts);
    const beforeDiff = await db.get({ stateKey: "pass" });
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60_000);
    await mergeControlPass(first.ctx, first.lock, companyId, tomorrow, facts);
    expect(posted).toHaveLength(1);
    // The restart lost the save after the post: the next worker has yesterday's day again.
    await db.set({ stateKey: "pass" }, beforeDiff);
    const restarted = worker(db, settings, issues);
    await mergeControlPass(restarted.ctx, restarted.lock, companyId, tomorrow, facts);
    expect(posted).toHaveLength(1);
    expect(posted[0]).toContain("<!-- merge-control: shadow-diff:");
  });
});
