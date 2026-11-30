import { readFile } from "node:fs/promises";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import { checkReuse, checkWorkflow } from "./checks.ts";
import {
  type EarlyChecks,
  type FastPathOptions,
  OPTIONS_PATH,
  parseOptions,
  type QueueShards,
  type SignatureReuse,
} from "./options.ts";
import { fastPathReport, formatReport } from "./report.ts";
import { earlyChecksSnippet, queueShardsSnippet } from "./snippets.ts";
import { needsOf } from "./workflow.ts";

const repoRoot = new URL("../../../../", import.meta.url);

const early: EarlyChecks = { job: "files", command: 'node "$BASE_DIR/check-files.mjs"' };
const reuse: SignatureReuse = {
  job: "reuse",
  note: "notes/{headRef}.md",
  line: "^- Signature: ",
  skips: ["build"],
  mayFail: ["files", "guard"],
};
const shards: QueueShards = {
  job: "build",
  pullRequestList: "PR_SHARDS",
  queueList: "QUEUE_SHARDS",
};

const options: FastPathOptions = {
  workflow: ".github/workflows/ci.yml",
  jobs: { changes: "changes", ciOk: "ci-ok", failFast: "fail-fast" },
  earlyChecks: early,
  signatureReuse: reuse,
  queueShards: shards,
};

const pullRequestShards = ["a", "b", "c"];
const queueShards = ["ab", "c"];

/** A small workflow wired for all three patterns, the first and third from their snippets. */
function workflow(
  edit: { early?: (job: string) => string; failFastIgnores?: string; queue?: string } = {},
): string {
  const earlyJob = earlyChecksSnippet(options.jobs, early);
  const build = queueShardsSnippet(shards, pullRequestShards, queueShards).replace(
    "    strategy:",
    `    needs: [changes, reuse]\n    if: \${{ needs.reuse.outputs.run == '' }}\n    strategy:`,
  );
  return `name: CI
env:
  PR_SHARDS: |
    a ./a/*
    b ./b/*
    c ./c/*
  QUEUE_SHARDS: |
${edit.queue ?? "    ab ./a/* ./b/*\n    c ./c/*"}

jobs:
  reuse:
    name: Signature-only push
    runs-on: ubuntu-24.04
    outputs:
      sha: \${{ steps.check.outputs.sha }}
      run: \${{ steps.check.outputs.run }}
    steps:
      - id: check
        run: node reuse.mjs
  changes:
    needs: reuse
    if: \${{ !cancelled() }}
    runs-on: ubuntu-24.04
    steps:
      - run: echo
${build}
  guard:
    name: Requirement guard
    needs: [changes, build]
    runs-on: ubuntu-24.04
    steps:
      - run: echo
${(edit.early ?? ((text: string) => text))(earlyJob)}
  fail-fast:
    runs-on: ubuntu-24.04
    steps:
      - run: |
          ignored='${edit.failFastIgnores ?? `["File checks (merge base'"'"'s copy)", "Requirement guard"]`}'
  ci-ok:
    needs:
      [
        reuse,
        changes,
        build,
        guard,
        files,
      ]
    runs-on: ubuntu-24.04
    steps:
      - run: echo
`;
}

function states(text: string) {
  return Object.fromEntries(
    checkWorkflow(text, options).map((report) => [report.pattern, report.state]),
  );
}

verifies("paperclip.ci-fast-path", () => {
  test("halonic's own opt-in file and ci.yml have all three patterns wired", async () => {
    const report = await fastPathReport(async (path) => readFile(new URL(path, repoRoot), "utf8"));
    expect(report.kind).toBe("checked");
    if (report.kind !== "checked") return;
    expect(
      report.patterns.map((pattern) => [pattern.pattern, pattern.state, pattern.missing]),
    ).toEqual([
      ["earlyChecks", "wired", []],
      ["signatureReuse", "wired", []],
      ["queueShards", "wired", []],
    ]);
  });

  test("a workflow built from the snippets has every pattern wired", () => {
    expect(states(workflow())).toEqual({
      earlyChecks: "wired",
      signatureReuse: "wired",
      queueShards: "wired",
    });
  });

  test("an early job that also waits for the build is missing, with its needs and the snippet", async () => {
    const text = workflow({
      early: (job) => job.replace("    needs: changes", "    needs: [changes, build]"),
    });
    const report = await fastPathReport(async (path) =>
      path === OPTIONS_PATH ? JSON.stringify(options) : text,
    );
    expect(report.kind).toBe("checked");
    if (report.kind !== "checked") return;
    const early = report.patterns[0];
    expect(early?.state).toBe("missing");
    expect(early?.missing).toEqual(["files must need only changes (it needs changes, build)."]);
    expect(early?.snippet).toContain("sha=$(git rev-parse --verify HEAD^1)");
    expect(formatReport(report)).toContain("earlyChecks: missing\n- files must need only changes");
  });

  test("an early job that runs the pull request's own code is missing", () => {
    const text = workflow({
      early: (job) => job.replace(`ref: \${{ steps.base.outputs.sha }}`, "ref: ''"),
    });
    expect(checkWorkflow(text, options)[0]?.missing).toEqual([
      "files must check out the merge ref's first parent (HEAD^1) and run that commit's code.",
    ]);
  });

  test("a fail-fast job that cancels on the full guard's failure leaves the reuse missing", () => {
    const text = workflow({ failFastIgnores: `["File checks (merge base'"'"'s copy)"]` });
    expect(checkReuse(text, options.jobs, reuse)).toEqual([
      'fail-fast cancels the run when "Requirement guard" fails; list it among the jobs it ignores.',
    ]);
  });

  test("a heavy job that doesn't test the reuse answer is missing", () => {
    const text = workflow().replace(`    if: \${{ needs.reuse.outputs.run == '' }}\n`, "");
    expect(checkReuse(text, options.jobs, reuse)).toEqual([
      "build doesn't skip on a reuse: its if needs needs.reuse.outputs.run == '' or needs.changes.outputs.reuse == ''.",
    ]);
  });

  test("a queue list as long as the pull request's is missing", () => {
    const text = workflow({ queue: "    a ./a/*\n    b ./b/*\n    c ./c/*" });
    expect(checkWorkflow(text, options)[2]?.missing).toContain(
      "QUEUE_SHARDS must have fewer shards than PR_SHARDS (3 against 3).",
    );
  });

  test("a section that isn't in the file is off", () => {
    const { earlyChecks: _, ...rest } = options;
    expect(checkWorkflow(workflow(), rest)[0]).toEqual({
      pattern: "earlyChecks",
      state: "off",
      missing: [],
    });
  });

  describe("the opt-in file", () => {
    test("an unknown key fails instead of turning a pattern off", () => {
      const { earlyChecks, ...rest } = options;
      expect(parseOptions({ ...rest, earlyCheck: earlyChecks })).toEqual({
        ok: false,
        errors: ["Unknown key earlyCheck."],
      });
    });

    test("a wrong value is named", () => {
      const parsed = parseOptions({
        ...options,
        signatureReuse: { ...options.signatureReuse, line: "(" },
      });
      expect(parsed).toEqual({
        ok: false,
        errors: ["signatureReuse.line isn't a valid regular expression."],
      });
    });

    test("it round-trips, with the workflow and the build job as defaults", () => {
      const { workflow: _, ...rest } = options;
      const { job: __, ...withoutJob } = shards;
      expect(parseOptions({ ...rest, queueShards: withoutJob })).toEqual({ ok: true, options });
    });

    test("a repo without the file isn't opted in, and a file that isn't JSON fails", async () => {
      expect(await fastPathReport(async () => undefined)).toEqual({ kind: "not-opted-in" });
      const report = await fastPathReport(async () => "{");
      expect(report.kind).toBe("invalid");
    });
  });

  test("needs reads inline, bracketed and dashed lists", () => {
    const job = (needs: string) => ({
      key: "lint",
      text: `\n  lint:\n    needs:${needs}\n    runs-on: a\n`,
    });
    expect(needsOf(job(" a"))).toEqual(["a"]);
    expect(needsOf(job(" [a, b-c]"))).toEqual(["a", "b-c"]);
    expect(needsOf(job("\n      - a\n      - b # why"))).toEqual(["a", "b"]);
  });
});
