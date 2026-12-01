import { verifies } from "@halonicjs/testing-spec";
import { afterEach, expect, test, vi } from "vitest";
import { pull, snapshot } from "../merge-control/merge-control.test-helper.ts";
import { gitBlobSha, reviewerScopeBlobs } from "./build-options.ts";
import {
  type MergeControlApi,
  type MergeFactsReader,
  mergeControlPass,
} from "./merge-control-job.ts";
import { passLock } from "./merge-control-lock.ts";
import {
  type MainScope,
  readMainScope,
  reviewerScopeQuery,
  scopeCheckDue,
  scopeDriftPass,
  scopeSummary,
} from "./merge-control-scope.ts";

const companyId = "company-1";
const built = { reviewerPaths: "a".repeat(40), routing: "b".repeat(40) };
const main = (routing: string, commit = "c".repeat(40)): MainScope => ({
  commit,
  reviewerPaths: built.reviewerPaths,
  routing,
});
const at = (minutes: number) => new Date(Date.UTC(2026, 10, 25, 8, minutes));

afterEach(() => {
  vi.unstubAllGlobals();
});

function fakeContext() {
  const stored = new Map<string, unknown>();
  const createComment = vi.fn(async () => ({}));
  const lines: string[] = [];
  const state = {
    get: async (key: { stateKey: string }) => stored.get(key.stateKey) ?? null,
    set: async (key: { stateKey: string }, value: unknown) => {
      stored.set(key.stateKey, value);
    },
  };
  const ctx = {
    config: {
      get: async () => ({
        mergeControl: { mode: "shadow", mergerLogin: "acme-queue" },
        readerAlertTask: "task-16007",
      }),
    },
    secrets: { resolve: vi.fn() },
    http: { fetch: vi.fn() },
    issues: { createComment },
    logger: { info: (line: string) => lines.push(line), error: (line: string) => lines.push(line) },
  } as unknown as MergeControlApi;
  return { ctx, lock: passLock(state as never), createComment, lines };
}

/** A reader that answers `main`'s scope whenever the pass asks for it. */
function reader(scope: MainScope | undefined): MergeFactsReader & { asked: boolean[] } {
  const asked: boolean[] = [];
  const read = async (_company: string, _now: Date, options = {}) => {
    const wanted = (options as { reviewerScope?: boolean }).reviewerScope === true;
    asked.push(wanted);
    const facts = { snapshot: snapshot({ pulls: [pull(3)] }), observed: [] };
    return wanted && scope !== undefined ? { ...facts, mainScope: scope } : facts;
  };
  return Object.assign(read, { asked });
}

const decisionLines = (lines: readonly string[]) =>
  lines.filter((line) => !line.includes("reviewer scope"));

verifies("paperclip.merge-control-reviewer-scope", () => {
  test("a different main scope alerts once, and approvals are still decided by the built scope", async () => {
    vi.stubGlobal("HALONIC_BUILT_REVIEWER_PATHS_BLOB", built.reviewerPaths);
    vi.stubGlobal("HALONIC_BUILT_ROUTING_BLOB", built.routing);
    const drift = fakeContext();
    const read = reader(main("d".repeat(40)));
    const first = await mergeControlPass(drift.ctx, drift.lock, companyId, at(0), read);
    await mergeControlPass(drift.ctx, drift.lock, companyId, at(1), read);
    await mergeControlPass(drift.ctx, drift.lock, companyId, at(61), read);
    expect(read.asked).toEqual([true, false, true]);
    expect(drift.createComment).toHaveBeenCalledTimes(1);
    const [task, text] = drift.createComment.mock.calls[0] as unknown as [string, string];
    expect(task).toBe("task-16007");
    expect(text).toContain("plugin reviewer scope behind main, redeploy");
    expect(text).toContain("routing.ts bbbbbbb");
    expect(text).toContain("routing.ts ddddddd");
    expect(first?.summary).toContain(
      "reviewer scope built reviewer-paths.ts aaaaaaa, routing.ts bbbbbbb, behind main ccccccc",
    );
    const same = fakeContext();
    await mergeControlPass(same.ctx, same.lock, companyId, at(0), reader(main(built.routing)));
    expect(same.createComment).not.toHaveBeenCalled();
    expect(decisionLines(drift.lines).slice(0, 3)).toEqual(decisionLines(same.lines).slice(0, 3));
  });

  test("the same main scope doesn't alert again; a new one does; matching again clears it", () => {
    const first = scopeDriftPass(built, undefined, main("d".repeat(40)), at(0));
    expect(first.alert).toBeDefined();
    const moved = scopeDriftPass(built, first.state, main("d".repeat(40), "e".repeat(40)), at(60));
    expect(moved.alert).toBeUndefined();
    const changed = scopeDriftPass(built, moved.state, main("f".repeat(40)), at(120));
    expect(changed.alert).toContain("routing.ts fffffff");
    const synced = scopeDriftPass(built, changed.state, main(built.routing), at(180));
    expect(synced.alert).toBeUndefined();
    expect(synced.state.alerted).toBeUndefined();
    expect(scopeDriftPass(built, synced.state, main("f".repeat(40)), at(240)).alert).toBeDefined();
  });

  test("a failed read keeps the last result and waits for the next hour", () => {
    const first = scopeDriftPass(built, undefined, main("d".repeat(40)), at(0));
    const failed = scopeDriftPass(built, first.state, undefined, at(60));
    expect(failed.alert).toBeUndefined();
    expect(failed.state.alerted).toBe(first.state.alerted);
    expect(scopeCheckDue(built, failed.state, at(119))).toBe(false);
    expect(scopeCheckDue(built, failed.state, at(120))).toBe(true);
    expect(scopeCheckDue(undefined, undefined, at(0))).toBe(false);
    expect(scopeSummary(undefined)).toBe("; reviewer scope: not a build");
  });

  test("main's scope is read as blob ids only, never the files' content", async () => {
    const query = vi.fn(async () => ({
      repository: {
        main: { target: { oid: "c".repeat(40) } },
        reviewerPaths: { oid: built.reviewerPaths },
        routing: { oid: "d".repeat(40) },
      },
    }));
    expect(await readMainScope(query, "acme/app")).toEqual(main("d".repeat(40)));
    expect(query).toHaveBeenCalledWith(reviewerScopeQuery, { owner: "acme", name: "app" });
    expect(reviewerScopeQuery).not.toMatch(/\btext\b|Blob/);
    await expect(readMainScope(async () => ({ repository: null }), "acme/app")).rejects.toThrow(
      "acme/app has no main branch or no reviewer scope files on it",
    );
  });

  test("the build names the blob shas git gives the scope's files", () => {
    expect(gitBlobSha(new TextEncoder().encode("hello\n"))).toBe(
      "ce013625030ba8dba906f756967f9e9ca394464a",
    );
    expect(reviewerScopeBlobs().reviewerPaths).toMatch(/^[0-9a-f]{40}$/);
  });
});
