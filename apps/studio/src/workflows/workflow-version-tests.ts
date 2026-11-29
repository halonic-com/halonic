import type { TestTally, VersionTests } from "@halonicjs/studio-feature-source-control/api";
import type {
  WorkflowRef,
  WorkflowsHost,
  WorkflowTests,
} from "@halonicjs/studio-feature-workflows/api";

/** What {@link workflowVersionTests} needs: the workflows host and where a workflow's file is. */
export interface WorkflowVersionTestsParts {
  readonly host: Pick<WorkflowsHost, "list" | "tests" | "runTests">;
  readonly pathOf: (ref: WorkflowRef) => Promise<string>;
}

/**
 * Create version's tests line from the workflows' own tests (checklist part 2, 2.6, CHECK Tests):
 * the workflows among a version's paths, by their file or their test file, and how their cases
 * last ended. Run again is there only while the host can run tests.
 *
 * @example
 * services.provide(VersionTestsService, workflowVersionTests({ host: workflows, pathOf: (ref) => workflows.filePath(ref) }));
 */
export function workflowVersionTests({ host, pathOf }: WorkflowVersionTestsParts): VersionTests {
  async function workflowsIn(paths: readonly string[]): Promise<readonly WorkflowRef[]> {
    const wanted = new Set(paths);
    const listed = await host.list();
    const files = await Promise.all(listed.map((ref) => pathOf(ref).catch(() => undefined)));
    return listed.filter((_, index) => {
      const file = files[index];
      return file !== undefined && (wanted.has(file) || wanted.has(testFileOf(file)));
    });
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

/** The test file beside a workflow's file: `answer-mail.yaml` → `answer-mail.test.yaml`. */
function testFileOf(path: string): string {
  return path.replace(/\.ya?ml$/, ".test$&");
}

/** How the cases with a result ended, together; `undefined` when none has run. */
function tallyOf(all: readonly WorkflowTests[]): TestTally | undefined {
  const results = all.flatMap((tests) => tests.cases.flatMap((one) => one.result ?? []));
  if (results.length === 0) return undefined;
  return { passed: results.filter((result) => result.passed).length, total: results.length };
}
