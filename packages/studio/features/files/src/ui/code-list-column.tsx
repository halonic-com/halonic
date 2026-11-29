import { Button, FilterChips } from "@halonicjs/studio-kit";
import type { WorkspaceContext } from "@halonicjs/studio-shell";
import { useCallback, useMemo, useState } from "react";
import { type PaneFile, treeContext } from "../code-page.ts";
import { filesWords } from "../files-words.ts";
import type { RenameAsks } from "../rename-request.ts";
import type { TreeFilter } from "../tree/tree-filter.ts";
import { FilesSidebarView } from "./files-sidebar-view.tsx";
import type { TreeNote } from "./tree-body.tsx";
import { type FilesToReviewView, useFilesToReview } from "./use-files-to-review.ts";

/**
 * What Code's list column gets: a place's list column's `context`, `open` and `setOpen`, so the
 * window can draw it in its own list column later (HAL-21069), plus Code's rename asks, which the
 * window then has to pass from the page as well.
 */
export interface CodeListColumnProps {
  /** The context of the feature that added Code's page. */
  readonly context: WorkspaceContext;
  /** The path of the file open in Code's content pane, or `undefined` for none. */
  readonly open: string | undefined;
  /** Opens a file in Code's content pane. */
  readonly setOpen: (path: string) => void;
  /**
   * Code's own rename asks, from its content pane's Rename and F2. The column takes these in place
   * of the window's, which belong to the sidebar's tree (`files.code-page`).
   */
  readonly renames: RenameAsks;
}

/** The pane as the tree reads it: a new one for each open file, so the tree reads it again. */
function paneOf(open: string | undefined, setOpen: (path: string) => void): PaneFile {
  return { get: () => open, show: setOpen, subscribe: () => () => {} };
}

const noFiles: ReadonlySet<string> = new Set();

/** The Changed chip, with its count once the files to review are read; none without the service. */
function changedChip(toReview: FilesToReviewView | undefined) {
  if (toReview === undefined) return [];
  const { found } = toReview;
  const count = found.kind === "ready" ? found.paths.size : undefined;
  return [
    {
      value: "changed" as const,
      label: filesWords.changedChip,
      ...(count === undefined
        ? {}
        : { count: { value: count, name: filesWords.changedCount(count) } }),
    },
  ];
}

/**
 * The line in place of the tree when Changed leaves no row: that none is to review once the list
 * is read and empty, or why it can't be read, with Try again. Nothing while the first read is out,
 * or while the list names a file the tree doesn't hold yet, as that line would not be true.
 */
function changedNote(toReview: FilesToReviewView | undefined): TreeNote | null {
  const found = toReview?.found;
  if (found?.kind === "ready" && found.paths.size === 0) return { text: filesWords.noChangedFiles };
  if (toReview === undefined || found?.kind !== "error") return null;
  const retry = (
    <Button
      variant="secondary"
      size="sm"
      busy={toReview.retrying}
      busyLabel={filesWords.retrying}
      onClick={toReview.retry}
    >
      {filesWords.retry}
    </Button>
  );
  return { text: filesWords.changedUnreadable(found.reason), action: retry };
}

/**
 * Code's list column (`files.code-page`, `files.code-list-chips`, `files.code-list-changed-chip`):
 * the "Code" title with **New file**, the search field, the All, Changed and Problems chips, and
 * the file tree. A file the tree opens shows in the content pane through `setOpen`; the open
 * file's row is marked.
 */
export function CodeListColumn({ context, open, setOpen, renames }: CodeListColumnProps) {
  const [filter, setFilter] = useState<TreeFilter>("all");
  const showAll = useCallback(() => setFilter("all"), []);
  const listContext = useMemo(
    () => treeContext(context, paneOf(open, setOpen)),
    [context, open, setOpen],
  );
  const toReview = useFilesToReview(context.services);
  // Flush inside 20px sides, so the chips start in line with the title and the search field.
  const chips = (
    <div className="px-5">
      <FilterChips<TreeFilter>
        label={filesWords.chipsLabel}
        options={[
          { value: "all", label: filesWords.allChip },
          ...changedChip(toReview),
          { value: "problems", label: filesWords.problemsChip },
        ]}
        value={filter}
        onChange={setFilter}
        flush
      />
    </div>
  );
  return (
    <FilesSidebarView
      context={listContext}
      title={filesWords.codeTitle}
      chips={chips}
      filter={filter}
      changed={toReview?.found.kind === "ready" ? toReview.found.paths : noFiles}
      {...(filter === "changed" ? { filterNote: changedNote(toReview) } : {})}
      showAll={showAll}
      pageAsks={renames}
    />
  );
}
