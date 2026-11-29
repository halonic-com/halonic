import type { TestTally, VersionTests } from "@halonicjs/studio-feature-source-control/api";
import type {
  WorkflowRef,
  WorkflowsHost,
  WorkflowTests,
} from "@halonicjs/studio-feature-workflows/api";
import { testFile, workflowFolder, workflowSuffix } from "./workflow-files.ts";

/** What {@link workflowVersionTests} needs: the workflows host. */
export interface WorkflowVersionTestsParts {
  readonly host: Pick<WorkflowsHost, "list" | "tests" | "runTests">;
}

/**
 * Create version's tests line from the workflows' own tests (checklist part 2, 2.6, CHECK Tests):
 * the workflows among a version's paths, by their file or their test file, and how their cases
 * last ended. Run again is there only while the host can run tests.
 *
 * @example
 * services.provide(VersionTestsService, workflowVersionTests({ host: workflows }));
 */
export function workflowVersionTests({ host }: WorkflowVersionTestsParts): VersionTests {
  /** The listed workflows whose file or test file is among the paths, without reading any file. */
  async function workflowsIn(paths: readonly string[]): Promise<readonly WorkflowRef[]> {
    const wanted = new Set(paths);
    const listed = await host.list();
    return listed.filter((ref) => wanted.has(workflowFileOf(ref)) || wanted.has(testFile(ref)));
  }

  const runTests = host.runTests?.bind(host);
  return {
    lastResult: async (paths) => {
      const refs = await workflowsIn(paths);
      return tallyOf(await Promise.all(refs.map((ref) => host.tests(ref))));
    },
    runAgain:
      runTests === undefined
        ? undefined
        : async (paths) => {
            const refs = await workflowsIn(paths);
            return tallyOf(await Promise.all(refs.map((ref) => runTests(ref, () => undefined))));
          },
  };
}

/** Where a workflow's file is by its name: `hubs/support/workflows/answer-mail.workflow.yaml`. */
function workflowFileOf({ hubId, id }: WorkflowRef): string {
  return `${workflowFolder(hubId)}/${id}${workflowSuffix}`;
}

/** How the cases with a result ended, together; `undefined` when none has run. */
function tallyOf(all: readonly WorkflowTests[]): TestTally | undefined {
  const results = all.flatMap((tests) => tests.cases.flatMap((one) => one.result ?? []));
  if (results.length === 0) return undefined;
  return { passed: results.filter((result) => result.passed).length, total: results.length };
}
