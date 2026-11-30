// The deploy's check that the snapshot's workspace has no error (requirement
// `deploy.workspace-errors`). The loader leaves a file with an error out of what it parsed, but
// the snapshot uploads every file as it is, so a file refused for a pasted key
// (`value-looks-like-key`, `secret-looks-like-key`) would still reach the definitions bucket.
// The refusal names each file, line and code, never the issue's message: the value the format
// refused stays out of the deploy's output.

import { loadWorkspace, type WorkspaceIssue } from "@halonicjs/workspace";
import { DeployError } from "./errors.ts";
import { FilesSource } from "./write-workspace-snapshot.ts";

/** Each error as `path:line (code)`, in the loader's order. */
function placesOf(errors: readonly WorkspaceIssue[]): string[] {
  return errors.map((issue) => `${issue.file}:${issue.line} (${issue.code})`);
}

/**
 * Loads the snapshot's `files` as the snapshot writer will, and refuses them when the loader
 * found an error, before the deploy creates or uploads anything. Warnings don't stop it.
 *
 * @throws DeployError `workspace-has-errors`, naming each error's file, line and code
 *
 * @example
 * await checkWorkspaceErrors(files); // throws: "… providers/gateway.yaml:4 (value-looks-like-key) …"
 */
export async function checkWorkspaceErrors(files: Readonly<Record<string, string>>): Promise<void> {
  const workspace = await loadWorkspace(new FilesSource(files));
  const errors = workspace.issues.filter((issue) => issue.severity === "error");
  if (errors.length === 0) return;
  const single = errors.length === 1;
  throw new DeployError(
    "workspace-has-errors",
    `The committed workspace has ${single ? "an error" : `${errors.length} errors`}, so nothing was deployed: ${placesOf(errors).join(", ")}.`,
    {
      fix: single
        ? "Fix it (halonic validate shows where), commit, then deploy again."
        : "Fix each one (halonic validate names them), commit, then deploy again.",
    },
  );
}
