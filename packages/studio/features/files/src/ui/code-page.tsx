import { EmptyState, FileIcon, usePresentation } from "@halonicjs/studio-kit";
import { listColumnClass } from "@halonicjs/studio-kit/list-column";
import type { ItemViewProps, PlaceSlotProps } from "@halonicjs/studio-shell";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { fixedPane, paneFile, treeContext } from "../code-page.ts";
import { fileItem } from "../file-item.ts";
import { filesWords } from "../files-words.ts";
import { codeFrameRenameAsks, renameAsks } from "../rename-request.ts";
import { CodeListColumn } from "./code-list-column.tsx";
import { type BesideList, FileView } from "./file-view.tsx";
import { FilesSidebarView } from "./files-sidebar-view.tsx";

/** The list column: the kit's one list-column size, scrolling on its own so the pane stays put. */
export const codeListColumnClass = `${listColumnClass} flex shrink-0 flex-col overflow-y-auto border-e border-border`;

/** Finds Code's list column while the window draws it (`CodeListFrame`), for **Go to Files**. */
const frameListQuery = "[data-code-list-frame]";

/** The content pane: the rest of the width, on the pane's surface. */
export const codePaneClass = "flex min-w-0 flex-1 flex-col bg-surface";

/** The pane's file has no sections of other features: those belong to an item's page. */
function NoSections() {
  return null;
}

/** The pane while no file is open: a region named by its heading. */
function NoFilePane() {
  return (
    <section
      className={`${codePaneClass} items-center justify-center`}
      data-pane="content"
      aria-label={filesWords.noFileTitle}
    >
      <EmptyState
        align="center"
        headingLevel={2}
        icon={<FileIcon />}
        title={filesWords.noFileTitle}
        description={filesWords.noFileDescription}
      />
    </section>
  );
}

/**
 * Code's page (`files.code-page`), like a chat: the file tree under the "Code" title in the list
 * column, and the file picked there in the content pane, which a click on another file replaces.
 * There are no file tabs; a Ctrl-click opens a file in a new window tab. The list column keeps its
 * own rename asks for the pane's file, and takes the window's, a file tab's Rename and other
 * features' reveal requests, only while it is on screen, so a Code page in a tab behind takes
 * nothing meant for the tree in view. A phone shows the tree alone, and a file opens as its own
 * page there.
 *
 * The open file is the one the shell keeps for the tab, when it gives one, so it stays when the
 * window crosses 900px. From there the window draws the tree in its own list column
 * (`CodeListFrame`, `listInFrame`), and the page is the content pane alone.
 */
export function CodePage({ context, open, setOpen, listInFrame = false }: ItemViewProps) {
  const desktop = usePresentation() === "desktop";
  const [ownPane] = useState(paneFile);
  const [ownAsks] = useState(renameAsks);
  const asks = listInFrame ? codeFrameRenameAsks : ownAsks;
  const listColumn = useRef<HTMLDivElement>(null);
  const ownPath = useSyncExternalStore(ownPane.subscribe, ownPane.get);
  const pane = useMemo(
    () => (setOpen === undefined ? ownPane : fixedPane(open, setOpen)),
    [ownPane, open, setOpen],
  );
  const path = setOpen === undefined ? ownPath : open;
  const paneContext = useMemo(() => treeContext(context, pane), [context, pane]);
  const list: BesideList = useMemo(
    () => ({
      rename: (path) => asks.ask(path),
      // The tree's Tab stop, or the line in its place when the chips leave no row. With neither,
      // as while Changed names a file the tree doesn't list, the checked chip. Its own query: a
      // selector list finds the first match in the page, and the chips come before the tree.
      focusTree: () => {
        const column = listInFrame
          ? document.querySelector<HTMLElement>(frameListQuery)
          : listColumn.current;
        const target =
          column?.querySelector<HTMLElement>('[data-path][tabindex="0"], [data-tree-note]') ??
          column?.querySelector<HTMLElement>('[role="radiogroup"] input:checked');
        target?.focus();
      },
    }),
    [asks, listInFrame],
  );
  if (!desktop) return <FilesSidebarView context={context} title={filesWords.codeTitle} />;
  return (
    <div className="flex h-full min-h-0 w-full">
      {listInFrame ? (
        // The window's list column holds the "Code" title; the page still names itself.
        <h1 className="sr-only">{filesWords.codeTitle}</h1>
      ) : (
        <div ref={listColumn} className={codeListColumnClass} data-pane="list">
          <CodeListColumn context={context} open={path} setOpen={pane.show} renames={asks} />
        </div>
      )}
      {path === undefined ? (
        <NoFilePane />
      ) : (
        // The file's own section names the pane. A new file is a new editor: nothing of the last
        // file's text or strips carries over.
        <div className={codePaneClass} data-pane="content">
          <FileView
            key={path}
            item={fileItem(path)}
            context={paneContext}
            Sections={NoSections}
            list={list}
          />
        </div>
      )}
    </div>
  );
}

/**
 * Code's tree in the window's list column, from 900px (`files.code-page`, `shell.rail-frame`): the
 * list column the page draws itself under 900px, sharing the tab's open file with the page and
 * taking the rename asks of its pane.
 */
export function CodeListFrame({ context, open, setOpen }: PlaceSlotProps) {
  return (
    <div data-code-list-frame="" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <CodeListColumn
        context={context}
        open={open}
        setOpen={setOpen}
        renames={codeFrameRenameAsks}
      />
    </div>
  );
}
