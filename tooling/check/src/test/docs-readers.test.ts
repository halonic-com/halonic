import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { loadContext } from "../lib/context.ts";
import { findRepoRoot, type WorkspacePackage } from "../lib/workspace.ts";
import { checkDocsReaders } from "../rules/docs-readers.ts";

const packages: WorkspacePackage[] = [
  { directory: ".", manifestPath: "package.json", manifest: { name: "@acme/root" } },
  { directory: "apps/cli", manifestPath: "apps/cli/package.json", manifest: { name: "acme" } },
];

// Built from parts, so this file doesn't read as a test reading the doc
// when the rule checks the real repo.
const up = "../".repeat(3);

const files: Readonly<Record<string, string>> = {
  "tooling/check/src/lib/affected-tests.ts": "",
  "docs/guides/runbook.md": "# Runbook\n",
  "apps/cli/turbo.json": JSON.stringify({
    tasks: { test: { inputs: ["$TURBO_DEFAULT$", "$TURBO_ROOT$/docs/guides/runbook.md"] } },
  }),
  "apps/cli/src/runbook.test.ts": [
    'import { readFileSync } from "node:fs";',
    "",
    `const runbook = new URL("${up}docs/guides/runbook.md", import.meta.url);`,
    'readFileSync(runbook, "utf8");',
    "",
  ].join("\n"),
};

const context = {
  files: Object.keys(files),
  packages,
  read: (file: string) => files[file] ?? "",
};

/** The `file:line message` of each finding for this map. */
function findings(listed: Readonly<Record<string, readonly string[]>>): string[] {
  return checkDocsReaders(context, listed).problems.map(
    ({ file, line, message }) => `${file}:${line ?? ""} ${message}`,
  );
}

verifies("check.docs-readers", () => {
  describe("tooling/check: docs-readers", () => {
    it("fails on a test reading a doc docsReaders doesn't list, and passes with the entry", () => {
      expect(findings({})).toEqual([
        `apps/cli/src/runbook.test.ts:3 This test reads docs/guides/runbook.md, but docsReaders in tooling/check/src/lib/affected-tests.ts doesn't list acme for it, so a change to that doc wouldn't run this test. Add "acme" to its entry.`,
      ]);
      expect(findings({ "docs/guides/runbook.md": ["acme"] })).toEqual([]);
    });

    it("fails on an entry for another package, or for a doc that doesn't exist", () => {
      expect(findings({ "docs/guides/runbook.md": ["acme", "@acme/format"] })).toEqual([
        "tooling/check/src/lib/affected-tests.ts: docsReaders lists @acme/format for docs/guides/runbook.md, but none of that package's tests read it. Remove @acme/format from its entry.",
      ]);
      expect(
        findings({ "docs/guides/runbook.md": ["acme"], "docs/guides/gone.md": ["acme"] }),
      ).toEqual([
        "tooling/check/src/lib/affected-tests.ts: docsReaders lists docs/guides/gone.md, which doesn't exist. Remove its entry.",
      ]);
    });

    it("fails on a reader's test task that doesn't list the doc as a Turbo input", () => {
      const turbo = (tasks: object) => ({
        ...context,
        read: (file: string) =>
          file === "apps/cli/turbo.json" ? JSON.stringify({ tasks }) : (files[file] ?? ""),
      });
      const listed = { "docs/guides/runbook.md": ["acme"] };
      const messages = (tasks: object) =>
        checkDocsReaders(turbo(tasks), listed).problems.map(
          ({ file, message }) => `${file}: ${message}`,
        );
      expect(
        messages({
          test: { dependsOn: ["test:part-1"], inputs: ["$TURBO_ROOT$/docs/guides/runbook.md"] },
          "test:part-1": { inputs: ["$TURBO_DEFAULT$"] },
          build: {},
        }),
      ).toEqual([
        `apps/cli/turbo.json: acme's tests read docs/guides/runbook.md, but the test:part-1 task in apps/cli/turbo.json doesn't list "$TURBO_ROOT$/docs/guides/runbook.md" as an input, so CI replays its cached result when only that doc changes. Add it to the task's inputs.`,
      ]);
      expect(messages({ build: {} })).toEqual([
        `apps/cli/turbo.json: acme's tests read docs/guides/runbook.md, but apps/cli/turbo.json has no test task listing it as an input, so CI replays their cached result when only that doc changes. Add a "test" task with "inputs": ["$TURBO_DEFAULT$", "$TURBO_ROOT$/docs/guides/runbook.md"].`,
      ]);
      const withoutTurbo = {
        ...context,
        files: context.files.filter((file) => file !== "apps/cli/turbo.json"),
      };
      expect(checkDocsReaders(withoutTurbo, listed).problems.map(({ file }) => file)).toEqual([
        "apps/cli/turbo.json",
      ]);
    });

    it("leaves the entries alone in a tree without the file that holds them", () => {
      const fixture = {
        ...context,
        files: context.files.filter((file) => file.startsWith("apps/")),
      };
      const problems = checkDocsReaders(fixture, { "docs/guides/gone.md": ["acme"] }).problems;
      expect(problems.map(({ file }) => file)).toEqual(["apps/cli/src/runbook.test.ts"]);
      expect(checkDocsReaders(fixture, { "docs/guides/runbook.md": ["acme"] }).problems).toEqual(
        [],
      );
    });

    it("finds a path the formatter put on the line after findRepoRoot()", () => {
      const read = () =>
        'readFileSync(\n  join(findRepoRoot(),\n    "docs/guides/runbook.md"),\n  "utf8",\n);\n';
      const problems = checkDocsReaders({ ...context, read }, {}).problems;
      expect(problems.map(({ line }) => line)).toEqual([3]);
    });

    it("passes on the real repo", () => {
      expect(checkDocsReaders(loadContext(findRepoRoot())).problems).toEqual([]);
    });
  });
});
