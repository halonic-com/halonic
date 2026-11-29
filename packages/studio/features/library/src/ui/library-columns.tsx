import type { LibraryItemKind } from "@halonicjs/app";
import { EmptyState, PlaceIcon, usePresentation } from "@halonicjs/studio-kit";
import { listColumnClass } from "@halonicjs/studio-kit/list-column";
import type { ReactNode } from "react";
import { tabLabel, tabSentence } from "../library-words.ts";

/**
 * The list column beside the content pane: the kit's one list-column size (`kit.list-column`),
 * scrolling on its own so the pane stays put (`library.list-column`).
 */
export const libraryListColumnClass = `${listColumnClass} flex shrink-0 flex-col overflow-y-auto border-e border-border`;

/**
 * The list in the window's list column (`shell.rail-frame`): the same list, scrolling on its own,
 * at the width the window's column sets.
 */
export const libraryListPartClass = "flex min-h-0 flex-1 flex-col overflow-y-auto";

/** The content pane: the rest of the width. */
export const contentPaneClass = "flex min-w-0 flex-1 items-center justify-center";

/** The props of {@link LibraryColumns}. */
export interface LibraryColumnsProps {
  /** The kind the list column shows, which the content pane names. */
  readonly kind: LibraryItemKind;
  /** The list column: the Library page. */
  readonly children: ReactNode;
  /**
   * The list alone, while the window draws it in its own list column; the page beside it is
   * {@link LibraryPane}. Without it, the list column and the content pane.
   */
  readonly part?: "list" | undefined;
}

/**
 * The desktop Library in the new design (`library.list-column`): the list column with the kinds'
 * chips and the items, and beside it the content pane, which names the selected kind and says
 * what it holds. A row opens its item in the tab, as today. A phone shows the list alone.
 */
export function LibraryColumns({ kind, children, part }: LibraryColumnsProps) {
  if (usePresentation() !== "desktop") return children;
  if (part === "list") {
    return (
      <div className={libraryListPartClass} data-pane="list">
        {children}
      </div>
    );
  }
  return (
    <div className="flex h-full min-h-0 w-full">
      <div className={libraryListColumnClass} data-pane="list">
        {children}
      </div>
      <ContentPane kind={kind} />
    </div>
  );
}

/**
 * The Library page while the window draws the list in its list column (`library.list-column`): the
 * content pane alone, under the page's one `h1`, for the shell's focus on a page that opens; the
 * list column shows the name.
 */
export function LibraryPane({ kind }: { readonly kind: LibraryItemKind }) {
  return (
    <div className="flex h-full min-h-0 w-full">
      <h1 className="sr-only">Library</h1>
      <ContentPane kind={kind} />
    </div>
  );
}

/** The content pane: the selected kind's name and what it holds, under the Library's icon. */
function ContentPane({ kind }: { readonly kind: LibraryItemKind }) {
  return (
    <section className={contentPaneClass} data-pane="content" aria-label={tabLabel(kind)}>
      <EmptyState
        align="center"
        headingLevel={2}
        icon={<PlaceIcon name="library" />}
        title={tabLabel(kind)}
        description={tabSentence(kind)}
      />
    </section>
  );
}
