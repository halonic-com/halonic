import { PresentationProvider, type ToastStore, ToastStoreProvider } from "@halonicjs/studio-kit";
import type { ItemRef, ItemViewProps, WorkspaceContext } from "@halonicjs/studio-shell";
import { act, useState } from "react";
import { codePageItem } from "../code-page.ts";
import type { FileReviewHost } from "../file-review.ts";
import type { FilesHost } from "../files-host.ts";
import { CodeListFrame, CodePage } from "../ui/code-page.tsx";
import { FilesSidebarView } from "../ui/files-sidebar-view.tsx";
import { filesLookup } from "./lookup.ts";
import { render } from "./render.tsx";
import { contextHost, listing, rowNamed, settled } from "./sidebar.ts";

/** How {@link showCodePage} draws the page. */
export interface CodePageOptions {
  readonly presentation?: "desktop" | "phone";
  /** The host's own parts, over a host listing `src/checkout/*.ts` and `README.md`. */
  readonly host?: Partial<FilesHost>;
  /** Draws the sidebar's Files view before the page, as the window does. */
  readonly withSidebar?: boolean;
  /** Draws the page while it is still loading or failing, without waiting for the listing. */
  readonly unsettled?: boolean;
  /** The app's changes to review; none by default, as where the app gives no review service. */
  readonly review?: FileReviewHost;
  /** The window's toasts, such as a fake that keeps a rename's or a delete's Undo. */
  readonly toasts?: ToastStore;
  /**
   * Draws the page as a window 900px or wider does: Code's tree in the window's list column, in
   * an `aside` before the page, sharing the tab's open file with it, and the page with `listInFrame`.
   */
  readonly listInFrame?: boolean;
}

/** What {@link showCodePage} drew, and what the page asked the window for. */
export interface ShownCodePage {
  readonly page: HTMLElement;
  /** The sidebar's Files view, when it was asked for. */
  readonly sidebar: HTMLElement | null;
  readonly opened: ItemRef[];
  readonly openedInNewTab: ItemRef[];
  readonly shownViews: string[];
}

function NoSections() {
  return null;
}

/** The window's list column and the page, sharing the open file as the shell keeps it for a tab. */
function FramedCodePage(props: ItemViewProps) {
  const [open, setOpen] = useState<string>();
  return (
    <>
      <aside>
        <CodeListFrame context={props.context} open={open} setOpen={setOpen} />
      </aside>
      <CodePage {...props} open={open} setOpen={setOpen} listInFrame />
    </>
  );
}

/** Draws Code's page with an invented workspace, as the window would, and waits for its listing. */
export async function showCodePage(options: CodePageOptions = {}): Promise<ShownCodePage> {
  const opened: ItemRef[] = [];
  const openedInNewTab: ItemRef[] = [];
  const shownViews: string[] = [];
  const host: FilesHost = {
    ...contextHost(),
    list: async () => listing(["src/checkout/orders.ts", "src/checkout/refunds.ts", "README.md"]),
    read: async (path) => `// ${path}\n`,
    ...options.host,
  };
  const context = {
    services: filesLookup(host, options.review),
    announcer: { announce: () => {} },
    openItem: (item: ItemRef) => opened.push(item),
    openItemInNewTab: (item: ItemRef) => openedInNewTab.push(item),
    showSidebarView: (viewId: string) => shownViews.push(viewId),
  } as unknown as WorkspaceContext;
  const props: ItemViewProps = { item: codePageItem, context, Sections: NoSections };
  const sidebar =
    options.withSidebar === true ? render(<FilesSidebarView context={context} />) : null;
  const view = (
    <PresentationProvider presentation={options.presentation ?? "desktop"}>
      {options.listInFrame === true ? <FramedCodePage {...props} /> : <CodePage {...props} />}
    </PresentationProvider>
  );
  const page = render(
    options.toasts === undefined ? (
      view
    ) : (
      <ToastStoreProvider store={options.toasts}>{view}</ToastStoreProvider>
    ),
  );
  if (options.unsettled !== true) await settled();
  return { page, sidebar, opened, openedInNewTab, shownViews };
}

/** One of the page's two panes. */
export function codePane(page: HTMLElement, name: "list" | "content"): HTMLElement | null {
  return page.querySelector<HTMLElement>(`[data-pane="${name}"]`);
}

/** Clicks the folders open, in order. */
export async function openFolders(page: HTMLElement, ...paths: string[]): Promise<void> {
  for (const path of paths) act(() => rowNamed(page, path).click());
  await settled();
}
