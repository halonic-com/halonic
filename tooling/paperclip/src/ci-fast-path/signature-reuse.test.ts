import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, test, vi } from "vitest";
import { checkEarly, checkReuse } from "./checks.ts";
import { type JobKeys, parseOptions, type SignatureReuse } from "./options.ts";
import { decide, main, type ReuseSettings, readSettings } from "./signature-reuse.ts";
import { signatureReuseSnippet } from "./snippets.ts";

const before = "a".repeat(40);
const after = "b".repeat(40);
const env = {
  GH_TOKEN: "test-token",
  REPO: "acme/app",
  BEFORE: before,
  AFTER: after,
  HEAD_REF: "ana/APP-1-docs",
  RUN_ID: "300",
  ATTEMPT: "1",
  DRAFT: "false",
  REUSE_NOTE: "notes/{headRef}.md",
  REUSE_LINE: "^- Signature: ",
  REUSE_WORKFLOW: "ci.yml",
  REUSE_CI_OK: "ci-ok",
  REUSE_JOB: "Signature-only push",
  REUSE_MAY_FAIL: "Note check\n",
  REUSE_ARTIFACTS: "test-results\n",
};

const settings = readSettings(env) as ReuseSettings;
const note = "notes/ana/APP-1-docs.md";
const passed = (name: string, extra: object = {}) => ({ name, conclusion: "success", ...extra });

/** GitHub's answers for a push that only signs the note, on top of run 200. */
function answers(edit: { patch?: string; jobs?: object[]; artifacts?: object[] } = {}) {
  const repo = "/repos/acme/app";
  return {
    [`${repo}/compare/${before}...${after}`]: {
      status: "ahead",
      ahead_by: 1,
      behind_by: 0,
      commits: [{ sha: after, parents: [{ sha: before }] }],
      files: [
        {
          filename: note,
          status: "modified",
          patch: edit.patch ?? "@@ -3 +3,2 @@\n context\n+- Signature: ed25519:abc",
        },
      ],
    },
    [`${repo}/actions/workflows/ci.yml/runs?event=pull_request&head_sha=${before}&per_page=100&page=1`]:
      {
        workflow_runs: [
          { id: 200, head_sha: before, head_branch: "ana/APP-1-docs", status: "completed" },
        ],
      },
    [`${repo}/actions/runs/200/jobs?filter=latest&per_page=100&page=1`]: {
      jobs: edit.jobs ?? [
        passed("build"),
        { name: "Note check", conclusion: "failure" },
        { name: "ci-ok", conclusion: "failure" },
      ],
    },
    [`${repo}/actions/runs/100/jobs?filter=latest&per_page=100&page=1`]: {
      jobs: [passed("build"), passed("ci-ok")],
    },
    "https://api.github.com/check-runs/9/annotations?per_page=100": [
      { title: "Signature-only push", message: "… reuses the results of run=100." },
    ],
    [`${repo}/actions/runs/200/artifacts?per_page=100&page=1`]: {
      artifacts: edit.artifacts ?? [{ name: "test-results", expired: false }],
    },
    [`${repo}/actions/runs/100/artifacts?per_page=100&page=1`]: {
      artifacts: [{ name: "test-results", expired: false }],
    },
  } as Record<string, unknown>;
}

const api = (table: Record<string, unknown>) => async (path: string) => {
  if (!(path in table)) throw new Error(`GitHub answered 404 for ${path}`);
  return table[path];
};

verifies("paperclip.ci-fast-path-tool", () => {
  describe("the shared signature-reuse step", () => {
    test("a push that only signs the note reuses the previous head's run", async () => {
      expect(await decide(settings, api(answers()))).toEqual({
        reuse: true,
        run: "200",
        why: `only ${note}'s signature lines changed since aaaaaaa`,
      });
    });

    test("a push that changes another line of the note runs in full", async () => {
      const decision = await decide(settings, api(answers({ patch: "+- Status: approved" })));
      expect(decision).toEqual({
        reuse: false,
        why: `${note} changes more than its signature lines`,
      });
    });

    test("a previous run with a failed job other than the ones that may fail runs in full", async () => {
      const jobs = [{ name: "build", conclusion: "failure" }, passed("ci-ok")];
      const decision = await decide(settings, api(answers({ jobs })));
      expect(decision).toEqual({
        reuse: false,
        why: "run 200 can't be reused: its job build (failure) didn't pass",
      });
    });

    test("a reuse of a reuse points at the run that has the results", async () => {
      const jobs = [
        passed("Signature-only push", { check_run_url: "https://api.github.com/check-runs/9" }),
        { name: "build", conclusion: "skipped" },
        passed("ci-ok"),
      ];
      expect(await decide(settings, api(answers({ jobs })))).toMatchObject({ run: "100" });
    });

    test("an expired artifact runs in full", async () => {
      const artifacts = [{ name: "test-results", expired: true }];
      expect(await decide(settings, api(answers({ artifacts })))).toEqual({
        reuse: false,
        why: "run 200's artifacts test-results are gone",
      });
    });

    test("a re-run or a missing setting runs in full before any request", () => {
      expect(readSettings({ ...env, ATTEMPT: "2" })).toEqual({
        reuse: false,
        why: "this is a re-run (attempt 2)",
      });
      expect(readSettings({ ...env, REUSE_CI_OK: "" })).toEqual({
        reuse: false,
        why: "REUSE_CI_OK isn't set",
      });
    });

    describe("the step", () => {
      let dir = "";
      afterEach(async () => {
        vi.restoreAllMocks();
        if (dir !== "") await rm(dir, { recursive: true, force: true });
      });

      test("writes the run output on a reuse, and a GitHub error is a full run, not a failure", async () => {
        vi.spyOn(console, "log").mockImplementation(() => {});
        dir = await mkdtemp(join(tmpdir(), "reuse-"));
        const output = join(dir, "output");
        const table = answers();
        const fetchImpl = async (url: string | URL | Request) => {
          const path = String(url).replace("https://api.github.com", "");
          return path in table
            ? new Response(JSON.stringify(table[path]), { status: 200 })
            : new Response(null, { status: 404 });
        };
        await main({ ...env, GITHUB_OUTPUT: output }, fetchImpl as typeof fetch);
        expect(await readFile(output, "utf8")).toBe("run=200\n");
        const failing = async () => new Response(null, { status: 502 });
        expect(await main(env, failing as typeof fetch)).toMatchObject({ reuse: false });
      });
    });
  });

  describe("the review's follow-ups", () => {
    const keys: JobKeys = { changes: "changes", ciOk: "ci-ok" };
    const reuse: SignatureReuse = {
      job: "reuse",
      note: "notes/{headRef}.md",
      line: "^- Signature: ",
      skips: ["build"],
      mayFail: ["note-check"],
    };

    test("a workflow built from the reuse snippet has the reuse wired", () => {
      const snippet = signatureReuseSnippet(".github/workflows/ci.yml", keys, reuse, {
        ciOk: "ci-ok",
        mayFail: ["Note check"],
      });
      const workflow = `jobs:\n${snippet}  changes:\n    needs: reuse\n    if: \${{ !cancelled() }}\n  build:\n    needs: [changes, reuse]\n    if: \${{ needs.reuse.outputs.run == '' }}\n  note-check:\n    name: Note check\n  ci-ok:\n    needs: [reuse, changes, build, note-check]\n`;
      expect(checkReuse(workflow, keys, reuse)).toEqual([]);
      expect(snippet).toContain("REUSE_LINE: '^- Signature: '");
      expect(snippet).toContain("REUSE_MAY_FAIL: |\n            Note check\n");
    });

    test("an early command that runs the pull request's own code is missing", () => {
      const early = { job: "files", command: "node scripts/check-files.mjs" };
      const workflow = `jobs:\n  files:\n    needs: changes\n    steps:\n      - run: git rev-parse --verify HEAD^1\n      - with:\n          ref: \${{ steps.base.outputs.sha }}\n      - run: ${early.command}\n  ci-ok:\n    needs: [files]\n`;
      expect(checkEarly(workflow, keys, early)).toEqual([
        "files's command must run code under $BASE_DIR (the merge base's checkout), not the pull request's.",
      ]);
    });

    test("a workflow path that leaves the repo is refused", () => {
      for (const workflow of ["../other/ci.yml", "/etc/ci.yml", ".github/../../ci.yml"]) {
        expect(parseOptions({ workflow, jobs: keys })).toEqual({
          ok: false,
          errors: [`workflow must be a path inside the repo, without .. (it is ${workflow}).`],
        });
      }
      expect(parseOptions({ workflow: 3, jobs: keys })).toEqual({
        ok: false,
        errors: ["workflow must be a non-empty string."],
      });
    });
  });
});
