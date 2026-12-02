import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { codePageItem } from "./code-page.ts";
import { type FilesRevealAnswer, requestFilesReveal } from "./reveal-request.ts";

/** How the window opens an item, as the workspace context gives it. */
type OpenItem = NonNullable<WorkspaceContext["openItem"]>;

/**
 * Opens Code's page in the active tab and asks its list column to show `path`, its folders open
 * and its row focused (`files.tree.reveal-request`). Code's list column is the one way to the file
 * tree, so every "show this in the files" leads here (`files.code-page`).
 *
 * @returns what the tree did with the path, as {@link requestFilesReveal} answers it
 * @example
 * void showInCode(context.openItem, "docs").then((answer) => answer === "nearest" && sayNoDocs());
 */
export function showInCode(openItem: OpenItem, path: string): Promise<FilesRevealAnswer> {
  const answer = requestFilesReveal(path);
  openItem(codePageItem);
  return answer;
}
