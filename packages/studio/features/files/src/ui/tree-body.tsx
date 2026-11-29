import type { ReactNode } from "react";
import { filesWords } from "../files-words.ts";

/** The line in place of the tree when the chips leave no row, and what the person can do then. */
export interface TreeNote {
  readonly text: string;
  /** Such as Try again after the files to review can't be read. */
  readonly action?: ReactNode;
}

/** The tree under the search field, or the quiet line that says why it has no rows. */
export function TreeBody({
  tree,
  files,
  note: given,
  noMatch,
}: {
  readonly tree: ReactNode;
  readonly files: readonly string[];
  /** The line in place of the tree when the chips leave no row, as "No problems in your files." */
  readonly note: TreeNote | null | undefined;
  /** The search finds nothing: its own status says so, and only this empty region stays. */
  readonly noMatch: boolean;
}) {
  // `workspace.yaml` alone stays a row, with a quiet line under it and no button: the + is the way in.
  const onlyWorkspaceFile = files.every((path) => path === "workspace.yaml");
  // `null`: the chips leave no row, but no line is true yet, as before the first read answers.
  // The empty tree stays out too, so the empty-workspace hint doesn't show under a chip.
  const note = given ?? undefined;
  const showTree = given === undefined && !noMatch;
  return (
    <>
      {/* The region stays in the page, so a screen reader reads the line once when it comes. */}
      <div role="status">
        {note !== undefined && !noMatch && (
          // Go to Files lands here when the chips leave no row to focus (`files.code-list-chips`).
          <p data-tree-note tabIndex={-1} className="px-5 py-2 text-small text-fg-muted">
            {note.text}
          </p>
        )}
      </div>
      {note?.action !== undefined && !noMatch && <div className="px-5">{note.action}</div>}
      {showTree && tree}
      {showTree && onlyWorkspaceFile && (
        <p className="px-3 py-2 text-small text-fg-muted">
          {filesWords.emptyTitle} {filesWords.emptyDescription}
        </p>
      )}
    </>
  );
}
