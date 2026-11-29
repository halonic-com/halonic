import { verifies } from "@halonicjs/testing-spec";
import { expect, test, vi } from "vitest";
import type { ActResult } from "../merge-control/act.ts";
import type { MergeAction } from "../merge-control/state.ts";
import { fakeHost } from "./fake-host.test-helper.ts";
import { branchRebaser, failedRebaseWakes, type RebaseSettings } from "./merge-control-rebase.ts";

const repo = "acme/tools";
const head = "7777aaaa00000000000000000000000000000000";
const secret = "ghs_branch_token_for_tests";

const update: Extract<MergeAction, { kind: "update-branch" }> = {
  kind: "update-branch",
  number: 7,
  pullId: "PR_7",
  branch: "mateo/HAL-7-thing",
  head,
  why: "conflicts with main",
};
const refused: ActResult = {
  action: "update-branch #7",
  outcome: "failed",
  error: "GitHub answered 200: Merge conflict",
};

/** GitHub's answers for the conflicting files: both sides changed `src/a.ts`. */
const get = vi.fn(async (path: string): Promise<unknown> => {
  const answers: Record<string, unknown> = {
    [`/repos/${repo}/pulls/7`]: { base: { ref: "main" } },
    [`/repos/${repo}/compare/main...${head}`]: {
      files: [{ filename: "src/a.ts" }, { filename: "src/b.ts" }],
    },
    [`/repos/${repo}/compare/${head}...main`]: { files: [{ filename: "src/a.ts" }] },
  };
  if (!(path in answers)) {
    throw new Error(`GitHub: GET ${path} answered 404.`);
  }
  return answers[path];
});

function setup(task = { id: "HAL-7", identifier: "HAL-7", status: "in_review" }) {
  const { host, writes } = fakeHost([{ ...task, assigneeAgentId: "agent-mateo" }]);
  const logger = { info: vi.fn(), error: vi.fn() };
  return { ctx: { ...host, logger }, writes, logger };
}

function input(results: readonly ActResult[], changes: { dryRun?: boolean; branch?: string } = {}) {
  const action = { ...update, branch: changes.branch ?? update.branch };
  return {
    companyId: "c1",
    repo,
    actions: [action],
    results,
    get,
    dryRun: changes.dryRun ?? false,
  };
}

verifies("paperclip.merge-control-rebase", () => {
  test("a refused rebase wakes the author once: the task to todo, one comment naming the files", async () => {
    const { ctx, writes } = setup();
    await failedRebaseWakes(ctx, input([refused]));
    expect(writes.map((write) => write.kind)).toEqual(["update", "comment", "wake"]);
    expect(writes[0]).toEqual({ kind: "update", issueId: "HAL-7", patch: { status: "todo" } });
    const comment = writes[1]?.kind === "comment" ? writes[1].body : "";
    expect(comment).toContain("#7 (head `7777aaaa0`) conflicts with `main`");
    expect(comment).toContain("Merge conflict");
    expect(comment).toContain("`src/a.ts`");
    expect(comment).not.toContain("src/b.ts");
  });

  test("a rebase GitHub took, a dry run or a branch without a task wakes nobody", async () => {
    const sent: ActResult = { action: "update-branch #7", outcome: "sent" };
    for (const run of [
      input([sent]),
      input([refused], { dryRun: true }),
      input([refused], { branch: "someone-else" }),
    ]) {
      const { ctx, writes } = setup();
      await failedRebaseWakes(ctx, run);
      expect(writes).toEqual([]);
    }
  });
});

verifies("paperclip.branch-update-write-scope", () => {
  const on: RebaseSettings = {
    mode: "act",
    repo,
    on: true,
    token: { type: "secret_ref", secretId: "branch" },
  };
  const secrets = { resolve: vi.fn(async () => secret) };
  const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));

  test("merge control builds the branch client only in act mode, switched on, with the branch credential and a reader", () => {
    expect(branchRebaser(secrets, "c1", on, fetch, get)).toBeDefined();
    for (const settings of [
      { ...on, mode: "shadow" as const },
      { ...on, on: false },
      { ...on, token: undefined },
    ]) {
      expect(branchRebaser(secrets, "c1", settings, fetch, get)).toBeUndefined();
    }
    expect(branchRebaser(secrets, "c1", on, fetch, undefined)).toBeUndefined();
    expect(secrets.resolve).not.toHaveBeenCalled();
  });

  test("its client checks the pull request before it asks for the token, and refuses another repository", async () => {
    const client = branchRebaser(secrets, "c1", on, fetch, get);
    const outcome = await client?.rebase({ repo: "acme/other", number: 7, head });
    expect(outcome).toEqual({
      kind: "refused",
      reason: "acme/other isn't a repository it may write to",
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(secrets.resolve).not.toHaveBeenCalled();
  });
});
