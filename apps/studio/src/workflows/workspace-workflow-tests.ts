import { MemoryBlobStore, MemoryRunStore } from "@halonicjs/adapter-memory";
import { MockLlmProvider, mockProviderType } from "@halonicjs/adapter-model-mock";
import type { Clock } from "@halonicjs/ports";
import { systemClock } from "@halonicjs/std";
import type {
  WorkflowRef,
  WorkflowTestResult,
  WorkflowTests,
} from "@halonicjs/studio-feature-workflows/api";
import { runWorkspaceTests, type TestDeps, type TestResult } from "@halonicjs/test-runner";
import { filesOf, type LoadedWorkspace } from "@halonicjs/workspace";
import { workflowGone } from "./workflow-errors.ts";

/** One workflow's last run of its tests: each case's result by its name, and when they ran. */
interface LastRun {
  readonly results: ReadonlyMap<string, WorkflowTestResult>;
  readonly ranAt: string;
}

/**
 * The workflows' tests as the desktop app runs them, with the same runner and test model as
 * `halonic test`: nothing real is reached and nothing is written to the workspace. It keeps each
 * workflow's last results in memory, so the Tests page and Create version's tests line show them
 * until the window closes.
 *
 * @example
 * const tests = new WorkspaceWorkflowTests();
 * await tests.run(workspace, ref, onResult);
 * tests.of(workspace, ref).cases[0]?.result?.passed; // true
 */
export class WorkspaceWorkflowTests {
  readonly #clock: Clock;
  /** The last run of each workflow's tests, by `hub/id`. */
  readonly #last = new Map<string, LastRun>();

  constructor(clock: Clock = systemClock) {
    this.#clock = clock;
  }

  /** The cases of the workflow's test files, each with its last result; throws when the workflow is gone. */
  of(workspace: LoadedWorkspace, { hubId, id }: WorkflowRef): WorkflowTests {
    const exists = filesOf(workspace, "workflow").some(
      (one) => one.hub === hubId && one.value.id === id,
    );
    if (!exists) throw workflowGone();
    const last = this.#last.get(`${hubId}/${id}`);
    return {
      cases: filesOf(workspace, "workflowTest")
        .filter((file) => file.hub === hubId && file.value.workflow === id)
        .flatMap((file) =>
          file.value.cases.map((one) => ({
            name: one.name,
            input: JSON.stringify(one.input, null, 2),
            endsIn: one.expect.final,
            result: last?.results.get(one.name),
          })),
        ),
      ranAt: last?.ranAt,
    };
  }

  /**
   * Runs the workflow's test cases, keeps their results, and calls `onResult` with each case's
   * place in {@link WorkspaceWorkflowTests.of}'s list. A failed case is a result, never an error.
   */
  async run(
    workspace: LoadedWorkspace,
    ref: WorkflowRef,
    onResult: (index: number, passed: boolean) => void,
  ): Promise<WorkflowTests> {
    const before = this.of(workspace, ref);
    const ranAt = this.#clock.now().toISOString();
    const suite = await runWorkspaceTests(
      { workspace, filter: { hub: ref.hubId, workflow: ref.id } },
      testDeps(this.#clock),
    );
    const results = new Map(suite.tests.map((test) => [test.name, resultOf(test)]));
    this.#last.set(`${ref.hubId}/${ref.id}`, { results, ranAt });
    before.cases.forEach((one, index) => {
      const result = results.get(one.name);
      if (result !== undefined) onResult(index, result.passed);
    });
    return this.of(workspace, ref);
  }
}

/** The test model and empty in-memory stores, as `halonic test` runs each case. */
function testDeps(clock: Clock): TestDeps {
  return {
    clock,
    model(script) {
      const provider = new MockLlmProvider(mockProviderType, script, () => "");
      return { provider, remaining: () => provider.remaining() };
    },
    stores: () => ({ runs: new MemoryRunStore(), blobs: new MemoryBlobStore() }),
  };
}

/**
 * A case's result as the Tests page shows it. It has no `runId`: the test's runs stay in the
 * runner's memory, so there is no run to open.
 */
function resultOf(test: TestResult): WorkflowTestResult {
  const final = test.failures.find((failure) => failure.kind === "final");
  const states = test.failures.find((failure) => failure.kind === "states");
  return {
    passed: test.passed,
    failure:
      final === undefined
        ? undefined
        : `Expected to end in "${final.expected}", ended in "${final.actual}".`,
    expectedPath: states?.expected,
    actualPath: states?.actual,
  };
}
