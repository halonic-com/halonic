import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, test } from "vitest";

const ci = readFileSync(new URL("../../../../.github/workflows/ci.yml", import.meta.url), "utf8");
const job = ci.slice(ci.indexOf("  base-tests:\n"), ci.indexOf("  guard:\n"));
const stepName = "Skip the walk-back if the pull request changes every failing test file";
const datedTest = "tooling/paperclip/src/plugin/scheduled.test.ts";

/** The shell script of the first step with this name, from its `run: |` block. */
function stepScript(text: string, name: string): string {
  const start = text.indexOf(`name: ${name}\n`);
  const lines = text.slice(start).split("\n");
  const body = lines.slice(lines.indexOf("        run: |") + 1);
  const end = body.findIndex((line) => line !== "" && !line.startsWith("          "));
  return body
    .slice(0, end)
    .map((line) => line.slice(10))
    .join("\n");
}

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/** A Turbo task in the run summary; `exitCode` null is a task that never ran. */
interface Task {
  readonly task: string;
  readonly directory: string;
  readonly exitCode: number | null;
}

interface Fixture {
  readonly tasks: readonly Task[];
  /** Vitest's result file per package folder: the test files and whether each failed. */
  readonly results?: Readonly<Record<string, Readonly<Record<string, "passed" | "failed">>>>;
  /** What `git diff --name-only <merge base> <merge ref>` lists. */
  readonly changed: readonly string[];
  readonly mergeRef?: string;
  readonly summary?: boolean;
}

interface StepRun {
  readonly status: number | null;
  readonly output: string;
  readonly githubOutput: string;
  readonly stepSummary: string;
}

/** Runs the step in a checkout made of `fixture`, with a stand-in `git`. */
function runStep(fixture: Fixture): StepRun {
  // Real path: Vitest writes absolute paths, and the step strips its $PWD.
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "ci-base-tests-fixed-")));
  folders.push(folder);
  const checkout = join(folder, "checkout");
  const bin = join(folder, "bin");
  mkdirSync(checkout);
  mkdirSync(bin);
  if (fixture.summary !== false) {
    const tasks = fixture.tasks.map((task) => ({
      task: task.task,
      directory: task.directory,
      command: "vitest run",
      execution: task.exitCode === null ? null : { exitCode: task.exitCode },
    }));
    write(join(checkout, ".turbo/runs/run.json"), JSON.stringify({ tasks }));
  }
  for (const [directory, files] of Object.entries(fixture.results ?? {})) {
    const testResults = Object.entries(files).map(([file, status]) => ({
      name: join(checkout, file),
      status,
      assertionResults: [],
    }));
    write(join(checkout, directory, "test-results/vitest.json"), JSON.stringify({ testResults }));
  }
  writeFileSync(join(bin, "changed.txt"), fixture.changed.map((file) => `${file}\n`).join(""));
  writeFileSync(
    join(bin, "git"),
    [
      "#!/usr/bin/env bash",
      `if [ "$1 $2 $3 $4" = "diff --name-only m0 merge" ]; then cat "${join(bin, "changed.txt")}"; exit 0; fi`,
      "exit 2",
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "git"), 0o755);
  const githubOutput = join(folder, "output.txt");
  const stepSummary = join(folder, "summary.md");
  writeFileSync(githubOutput, "");
  writeFileSync(stepSummary, "");
  const result = spawnSync("bash", ["-e", "-c", stepScript(ci, stepName)], {
    cwd: checkout,
    encoding: "utf8",
    env: {
      PATH: `${bin}:${process.env["PATH"] ?? ""}`,
      MERGE_BASE: "m0",
      MERGE_REF: fixture.mergeRef ?? "merge",
      GITHUB_OUTPUT: githubOutput,
      GITHUB_STEP_SUMMARY: stepSummary,
    },
  });
  return {
    status: result.status,
    output: `${result.stdout}${result.stderr}`,
    githubOutput: readFileSync(githubOutput, "utf8"),
    stepSummary: readFileSync(stepSummary, "utf8"),
  };
}

const paperclip = "tooling/paperclip";
const failedTest: Task = { task: "test", directory: paperclip, exitCode: 1 };

verifies("check.base-tests-fixed-by-pr", () => {
  describe("the merge base's tests don't walk back from failures the pull request fixes", () => {
    test("a pull request that changes the failing test file skips the walk-back", () => {
      const run = runStep({
        tasks: [failedTest, { task: "test", directory: "packages/core/events", exitCode: 0 }],
        results: {
          [paperclip]: { [datedTest]: "failed", [`${paperclip}/src/other.test.ts`]: "passed" },
        },
        changed: [datedTest, ".changeset/fix.md"],
      });
      expect(run.status, run.output).toBe(0);
      expect(run.githubOutput).toBe("fixed=true\n");
      expect(run.output).toContain(
        `Fixed by this pull request::${datedTest} fail on the merge base`,
      );
      expect(run.stepSummary).toContain(`- \`${datedTest}\``);
    });

    test("a failing test file the pull request doesn't change still walks back", () => {
      const run = runStep({
        tasks: [failedTest],
        results: { [paperclip]: { [datedTest]: "failed" } },
        changed: ["packages/core/events/src/index.ts"],
      });
      expect(run.status, run.output).toBe(0);
      expect(run.githubOutput).toBe("");
      expect(run.output).toContain(
        `${datedTest} fails on the merge base and this pull request doesn't change it, so the baseline walks back.`,
      );
    });

    test("one unchanged failing file among changed ones still walks back", () => {
      const run = runStep({
        tasks: [failedTest, { task: "test", directory: "packages/core/events", exitCode: 1 }],
        results: {
          [paperclip]: { [datedTest]: "failed" },
          "packages/core/events": { "packages/core/events/src/log.test.ts": "failed" },
        },
        changed: [datedTest],
      });
      expect(run.githubOutput).toBe("");
      expect(run.output).toContain("packages/core/events/src/log.test.ts fails on the merge base");
    });

    test("a failure it can't tie to a test file still walks back", () => {
      const cases: ReadonlyArray<readonly [Fixture, string]> = [
        [{ tasks: [failedTest], changed: [datedTest] }, "failed without a result file"],
        [
          { tasks: [{ ...failedTest, exitCode: null }], changed: [datedTest] },
          "failed without a result file",
        ],
        [
          { tasks: [{ task: "build", directory: paperclip, exitCode: 1 }], changed: [datedTest] },
          "tooling/paperclip's build task failed",
        ],
        [
          {
            tasks: [failedTest],
            results: { [paperclip]: { [datedTest]: "passed" } },
            changed: [datedTest],
          },
          "no test file in its results did",
        ],
        [{ tasks: [failedTest], summary: false, changed: [datedTest] }, "no Turbo run summary"],
        [{ tasks: [], changed: [datedTest] }, "names no failed task"],
        [
          {
            tasks: [failedTest],
            results: { [paperclip]: { [datedTest]: "failed" } },
            changed: [datedTest],
            mergeRef: "",
          },
          "no merge commit",
        ],
      ];
      for (const [fixture, reason] of cases) {
        const run = runStep(fixture);
        expect(run.status, run.output).toBe(0);
        expect(run.githubOutput, reason).toBe("");
        expect(run.output).toContain(reason);
      }
    });

    test("it runs after the merge base's tests and gates the walk-back", () => {
      const fixed = job.indexOf(`name: ${stepName}`);
      expect(fixed).toBeGreaterThan(
        job.indexOf("name: Run the merge base's tests without reading any cache"),
      );
      expect(fixed).toBeLessThan(job.indexOf("name: Walk back to main's newest green commit"));
      expect(job).toContain(
        "if: steps.base-test-run.outcome == 'failure' && steps.fixed-by-pr.outputs.fixed != 'true'",
      );
      expect(job.match(/turbo run test .*--summarize/g)).toHaveLength(2);
    });
  });
});
