import type {
  WorkflowListing,
  WorkflowRef,
  WorkflowTests,
} from "@halonicjs/studio-feature-workflows/api";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it, vi } from "vitest";
import { workflowVersionTests } from "./workflow-version-tests.ts";

const listing = (id: string): WorkflowListing => ({
  hubId: "support",
  id,
  name: id,
  problems: { errors: 0, warnings: 0 },
  runs: { waiting: 0, running: 0 },
});

const ran = (...passed: boolean[]): WorkflowTests => ({
  cases: passed.map((one, index) => ({
    name: `case ${index}`,
    input: "{}",
    result: { passed: one },
  })),
});

const never: WorkflowTests = { cases: [{ name: "new case", input: "{}" }] };

/** Two workflows, `answer-mail` and `weekly-report`, whose tests answer `tests` and `rerun`. */
function parts(tests: Record<string, WorkflowTests>, rerun?: Record<string, WorkflowTests>) {
  const runTests = vi.fn(async (ref: WorkflowRef) => rerun?.[ref.id] ?? { cases: [] });
  const testsOf = vi.fn(async (ref: WorkflowRef) => tests[ref.id] ?? { cases: [] });
  const host = {
    list: async () => [listing("answer-mail"), listing("weekly-report")],
    tests: testsOf,
    ...(rerun === undefined ? {} : { runTests }),
  };
  const pathOf = async (ref: WorkflowRef) => `hubs/${ref.hubId}/workflows/${ref.id}.yaml`;
  return { tests: workflowVersionTests({ host, pathOf }), runTests, testsOf };
}

verifies("source-control.create-version-tests", () => {
  describe("workflowVersionTests", () => {
    it("counts how the cases of the version's workflows last ended", async () => {
      const { tests } = parts({
        "answer-mail": ran(true, false, true),
        "weekly-report": ran(true),
      });
      expect(await tests.lastResult(["hubs/support/workflows/answer-mail.yaml"])).toEqual({
        passed: 2,
        total: 3,
      });
    });

    it("finds a workflow by its test file too", async () => {
      const { tests } = parts({ "weekly-report": ran(true) });
      expect(await tests.lastResult(["hubs/support/workflows/weekly-report.test.yaml"])).toEqual({
        passed: 1,
        total: 1,
      });
    });

    it("has no result when no case has run, or no workflow is in the version", async () => {
      const { tests, testsOf } = parts({ "answer-mail": never });
      expect(await tests.lastResult(["hubs/support/workflows/answer-mail.yaml"])).toBeUndefined();
      expect(await tests.lastResult(["README.md"])).toBeUndefined();
      expect(testsOf).toHaveBeenCalledTimes(1);
    });

    it("runs only the version's workflows again, and only where the host can", async () => {
      const { tests, runTests } = parts(
        { "answer-mail": ran(false) },
        { "answer-mail": ran(true), "weekly-report": ran(false) },
      );
      expect(await tests.runAgain?.(["hubs/support/workflows/answer-mail.yaml"])).toEqual({
        passed: 1,
        total: 1,
      });
      expect(runTests).toHaveBeenCalledTimes(1);
      expect(parts({}).tests.runAgain).toBeUndefined();
    });
  });
});
