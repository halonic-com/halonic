import { fileURLToPath } from "node:url";
import { verifies } from "@halonicjs/testing-spec";
import { build } from "esbuild";
import { afterEach, expect, test, vi } from "vitest";
import { pull, snapshot } from "../merge-control/merge-control.test-helper.ts";
import { gitBlobSha, reviewerScopeBlobs, reviewerScopeFiles } from "./build-options.ts";
import {
  type MergeControlApi,
  type MergeFactsReader,
  mergeControlPass,
} from "./merge-control-job.ts";
import { passLock } from "./merge-control-lock.ts";
import {
  type MainScope,
  mainScopeOrNone,
  readMainScope,
  reviewerScopeQuery,
  reviewerScopeRoot,
  scopeCheckDue,
  scopeDriftPass,
  scopeSummary,
} from "./merge-control-scope.ts";
import { withRequiredSettings } from "./required-settings.test-helper.ts";

const companyId = "company-1";
const built = { "reviewer-paths.ts": "a".repeat(40), "routing.ts": "b".repeat(40) };
const main = (routing: string | null, commit = "c".repeat(40)): MainScope => ({
  commit,
  blobs: { "reviewer-paths.ts": built["reviewer-paths.ts"], "routing.ts": routing },
});
const at = (minutes: number) => new Date(Date.UTC(2026, 10, 25, 8, minutes));

afterEach(() => {
  vi.unstubAllGlobals();
});

function fakeContext(createComment = vi.fn(async () => ({}))) {
  const stored = new Map<string, unknown>();
  const lines: string[] = [];
  const order: string[] = [];
  const state = {
    get: async (key: { stateKey: string }) => stored.get(key.stateKey) ?? null,
    set: async (key: { stateKey: string }, value: unknown) => {
      order.push("save");
      stored.set(key.stateKey, value);
    },
  };
  const ctx = {
    config: {
      get: async () =>
        withRequiredSettings({
          mergeControl: { mode: "shadow", mergerLogin: "acme-queue" },
          readerAlertTask: "task-16007",
        }),
    },
    secrets: { resolve: vi.fn(async () => "ghs_reader_token_for_tests") },
    http: { fetch: vi.fn() },
    issues: {
      createComment: async (...args: unknown[]) => {
        order.push("post");
        return await (createComment as (...args: unknown[]) => Promise<unknown>)(...args);
      },
    },
    logger: { info: (line: string) => lines.push(line), error: (line: string) => lines.push(line) },
  } as unknown as MergeControlApi;
  return { ctx, lock: passLock(state as never), createComment, lines, order };
}

/** A reader that answers `main`'s scope whenever the pass asks for it. */
function reader(
  scope: MainScope | undefined | (() => MainScope | undefined),
): MergeFactsReader & { asked: (readonly string[] | undefined)[] } {
  const asked: (readonly string[] | undefined)[] = [];
  const read = async (_company: string, _now: Date, options = {}) => {
    const files = (options as { reviewerScope?: readonly string[] }).reviewerScope;
    asked.push(files);
    const facts = { snapshot: snapshot({ pulls: [pull(3)] }), observed: [] };
    const answer = typeof scope === "function" ? scope() : scope;
    return files !== undefined && answer !== undefined ? { ...facts, mainScope: answer } : facts;
  };
  return Object.assign(read, { asked });
}

const decisionLines = (lines: readonly string[]) =>
  lines.filter((line) => !line.includes("reviewer scope"));

const files = Object.keys(built);

verifies("paperclip.merge-control-reviewer-scope", () => {
  test("a different main scope alerts once, and approvals are still decided by the built scope", async () => {
    vi.stubGlobal("HALONIC_BUILT_REVIEWER_SCOPE", JSON.stringify(built));
    const drift = fakeContext();
    const read = reader(main("d".repeat(40)));
    const first = await mergeControlPass(drift.ctx, drift.lock, companyId, at(0), read);
    await mergeControlPass(drift.ctx, drift.lock, companyId, at(1), read);
    await mergeControlPass(drift.ctx, drift.lock, companyId, at(61), read);
    expect(read.asked).toEqual([files, undefined, files]);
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
    await mergeControlPass(
      same.ctx,
      same.lock,
      companyId,
      at(0),
      reader(main(built["routing.ts"])),
    );
    expect(same.createComment).not.toHaveBeenCalled();
    expect(decisionLines(drift.lines).slice(0, 3)).toEqual(decisionLines(same.lines).slice(0, 3));
  });

  test("the alert is posted after the pass saves its state", async () => {
    vi.stubGlobal("HALONIC_BUILT_REVIEWER_SCOPE", JSON.stringify(built));
    const fake = fakeContext();
    await mergeControlPass(fake.ctx, fake.lock, companyId, at(0), reader(main("d".repeat(40))));
    const firstPost = fake.order.indexOf("post");
    expect(firstPost).toBeGreaterThan(0);
    expect(fake.order.slice(0, firstPost)).toContain("save");
  });

  test("a failed alert post is posted again at the next hourly check", async () => {
    vi.stubGlobal("HALONIC_BUILT_REVIEWER_SCOPE", JSON.stringify(built));
    const createComment = vi
      .fn(async () => ({}))
      .mockRejectedValueOnce(new Error("Paperclip unavailable"));
    const fake = fakeContext(createComment);
    const read = reader(main("d".repeat(40)));
    await mergeControlPass(fake.ctx, fake.lock, companyId, at(0), read);
    await mergeControlPass(fake.ctx, fake.lock, companyId, at(30), read);
    expect(createComment).toHaveBeenCalledTimes(1);
    await mergeControlPass(fake.ctx, fake.lock, companyId, at(60), read);
    expect(createComment).toHaveBeenCalledTimes(2);
    await mergeControlPass(fake.ctx, fake.lock, companyId, at(120), read);
    expect(createComment).toHaveBeenCalledTimes(2);
    expect(fake.lines.join("\n")).toContain("couldn't post the reviewer scope alert");
  });

  test("a failed scope read still decides, and the summary keeps the last result", async () => {
    vi.stubGlobal("HALONIC_BUILT_REVIEWER_SCOPE", JSON.stringify(built));
    const answers = [main("d".repeat(40)), undefined];
    const fake = fakeContext();
    const read = reader(() => answers.shift());
    await mergeControlPass(fake.ctx, fake.lock, companyId, at(0), read);
    const linesBefore = fake.lines.length;
    const failed = await mergeControlPass(fake.ctx, fake.lock, companyId, at(60), read);
    expect(read.asked).toEqual([files, files]);
    expect(failed?.summary).toContain("behind main ccccccc");
    expect(decisionLines(fake.lines.slice(linesBefore)).length).toBeGreaterThan(0);
    const logger = { info: vi.fn() };
    const none = await mainScopeOrNone(logger, companyId, async () => {
      throw new Error("GitHub said 502");
    });
    expect(none).toBeUndefined();
    expect(logger.info).toHaveBeenCalledWith(
      "Merge control: couldn't read main's reviewer scope: GitHub said 502",
      { companyId },
    );
  });

  test("the same main scope doesn't alert again; a new one does; matching again clears it", () => {
    const first = scopeDriftPass(built, undefined, main("d".repeat(40)), at(0));
    expect(first.alert).toBeDefined();
    const moved = scopeDriftPass(built, first.state, main("d".repeat(40), "e".repeat(40)), at(60));
    expect(moved.alert).toBeUndefined();
    const changed = scopeDriftPass(built, moved.state, main("f".repeat(40)), at(120));
    expect(changed.alert).toContain("routing.ts fffffff");
    const synced = scopeDriftPass(built, changed.state, main(built["routing.ts"]), at(180));
    expect(synced.alert).toBeUndefined();
    expect(synced.state.alerted).toBeUndefined();
    expect(scopeDriftPass(built, synced.state, main("f".repeat(40)), at(240)).alert).toBeDefined();
  });

  test("a changed imported scope file alone alerts once, though the other files match", () => {
    const routine = "reviewer-paths-routine.ts";
    const fourFiles = {
      ...built,
      [routine]: "1".repeat(40),
      "reviewer-paths-manifest.ts": "2".repeat(40),
    };
    const onMain = { commit: "c".repeat(40), blobs: { ...fourFiles, [routine]: "3".repeat(40) } };
    const first = scopeDriftPass(fourFiles, undefined, onMain, at(0));
    expect(first.alert).toContain(`${routine} 3333333`);
    expect(scopeDriftPass(fourFiles, first.state, onMain, at(60)).alert).toBeUndefined();
  });

  test("two main scopes that share a 7-character prefix each alert", () => {
    const first = scopeDriftPass(
      built,
      undefined,
      main(`${"d".repeat(7)}${"1".repeat(33)}`),
      at(0),
    );
    const second = scopeDriftPass(
      built,
      first.state,
      main(`${"d".repeat(7)}${"2".repeat(33)}`),
      at(60),
    );
    expect(first.alert).toBeDefined();
    expect(second.alert).toBeDefined();
  });

  test("a scope file missing on main counts as drift", () => {
    const gone = scopeDriftPass(built, undefined, main(null), at(0));
    expect(gone.alert).toContain("routing.ts missing");
    expect(scopeSummary(built, gone.state)).toContain("behind main ccccccc");
  });

  test("a failed read keeps the last result and waits for the next hour", () => {
    const first = scopeDriftPass(built, undefined, main("d".repeat(40)), at(0));
    const failed = scopeDriftPass(built, first.state, undefined, at(60));
    expect(failed.alert).toBeUndefined();
    expect(failed.state.alerted).toBe(first.state.alerted);
    expect(scopeCheckDue(built, failed.state, at(119))).toBe(false);
    expect(scopeCheckDue(built, failed.state, at(120))).toBe(true);
    expect(scopeCheckDue(built, { checkedAt: "not a time" }, at(0))).toBe(true);
    expect(scopeCheckDue(undefined, undefined, at(0))).toBe(false);
    expect(scopeSummary(undefined)).toBe("; reviewer scope: not a build");
  });

  test("main's scope is read as blob ids only, never the files' content", async () => {
    const query = vi.fn(async () => ({
      repository: {
        main: { target: { oid: "c".repeat(40) } },
        f0: { oid: built["reviewer-paths.ts"] },
        f1: null,
      },
    }));
    expect(await readMainScope(query, "acme/app", files)).toEqual(main(null));
    expect(query).toHaveBeenCalledWith(reviewerScopeQuery(files), { owner: "acme", name: "app" });
    expect(reviewerScopeQuery(files)).toContain(
      `f1: object(expression: "main:${reviewerScopeRoot}routing.ts") { oid }`,
    );
    expect(reviewerScopeQuery(files)).not.toMatch(/\btext\b|Blob/);
    await expect(
      readMainScope(async () => ({ repository: null }), "acme/app", files),
    ).rejects.toThrow("acme/app has no main branch");
  });

  test("the build names the blob shas git gives the scope's files", () => {
    expect(gitBlobSha(new TextEncoder().encode("hello\n"))).toBe(
      "ce013625030ba8dba906f756967f9e9ca394464a",
    );
    expect(Object.keys(reviewerScopeBlobs())).toEqual(reviewerScopeFiles);
    for (const sha of Object.values(reviewerScopeBlobs())) {
      expect(sha).toMatch(/^[0-9a-f]{40}$/);
    }
  });

  test("the scope's files are reviewer-paths.ts and its whole import closure, as esbuild bundles it", async () => {
    const root = fileURLToPath(new URL("../../../../", import.meta.url));
    const result = await build({
      entryPoints: [`${reviewerScopeRoot}reviewer-paths.ts`],
      absWorkingDir: root,
      bundle: true,
      platform: "node",
      format: "esm",
      packages: "external",
      write: false,
      metafile: true,
      logLevel: "silent",
    });
    const closure = Object.keys(result.metafile.inputs)
      .map((path) => path.slice(reviewerScopeRoot.length))
      .sort();
    expect(closure).toEqual([...reviewerScopeFiles].sort());
  });
});
