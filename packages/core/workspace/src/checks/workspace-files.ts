import type { LoadedFile, WorkspaceIssue } from "../load-workspace.ts";
import { settingsPath } from "../places.ts";
import type { CheckContext } from "./check-context.ts";

/** The code of the issue for a workspace without a `workspace.yaml`. */
export const missingWorkspaceFileCode = "missing-workspace-file";

/** A workspace without a `workspace.yaml`. A file there that didn't parse has its own issue instead. */
export function checkWorkspaceFile(context: CheckContext): WorkspaceIssue[] {
  if (context.hasReadKind("workspace")) {
    return [];
  }
  return [context.error(settingsPath, [], missingWorkspaceFileCode, `Missing ${settingsPath}`)];
}

/**
 * A workflow test must test a workflow of its own hub (or of the root, for a
 * test at the root). A test of a workflow whose own file failed isn't
 * reported: that file's errors are the cause, and a second error on the test
 * would hide them (HAL-12126).
 */
export function checkTestTargets(context: CheckContext): WorkspaceIssue[] {
  return context.filesOf("workflowTest").flatMap((test) => {
    const target = test.value.workflow;
    if (context.nameableIds("workflow", test.hub).has(target)) {
      return [];
    }
    const message = `Test targets unknown workflow "${target}"`;
    return [context.error(test.path, ["workflow"], "unknown-workflow", message)];
  });
}

/**
 * Two files of one kind in one hub (or both at the root) with the same id.
 * As in the old loader, each file after the first, by path, gets the issue
 * and names the first.
 */
export function checkDuplicateIds(context: CheckContext): WorkspaceIssue[] {
  const firstWithId = new Map<string, LoadedFile>();
  const issues: WorkspaceIssue[] = [];
  for (const file of context.files) {
    const id = idOf(file);
    if (id === undefined) {
      continue;
    }
    const key = [file.kind, file.hub ?? "", id].join("\n");
    const first = firstWithId.get(key);
    if (first === undefined) {
      firstWithId.set(key, file);
      continue;
    }
    const message = `Duplicate id "${id}" (also in ${first.path})`;
    issues.push(context.error(file.path, ["id"], "duplicate-id", message));
  }
  return issues;
}

/** A file's id; `undefined` for a kind without one, such as a workflow test. */
function idOf(file: LoadedFile): string | undefined {
  return "id" in file.value ? file.value.id : undefined;
}
