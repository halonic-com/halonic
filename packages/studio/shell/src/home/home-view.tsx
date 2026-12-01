import {
  BackIcon,
  Button,
  FramedPanel,
  SidebarFrame,
  useNarrow,
  usePresentation,
} from "@halonicjs/studio-kit";
import { type ReactNode, useRef } from "react";
import { flushSync } from "react-dom";
import { focusRow, visibleRowIds } from "../overview/row-focus.ts";
import type {
  HomeContentPaneProps,
  HomeListColumnProps,
  HomeViewContribution,
} from "../points/home.ts";
import type { Registered } from "../points/point-store.ts";
import { homeLocation, type TabSet } from "../tabs/tab-set.ts";
import { LoadedView } from "../view-loading.tsx";
import { usePlaceOpenItem } from "../window/place-open-items.ts";
import type { WorkspaceContext } from "../workspace-context.ts";
import { HomeOpenChat } from "./home-section.tsx";

/** Home's words that the shell's Home view adds. "Back to Home" waits on the board's wording pick. */
export const homeViewWords = {
  /** Leads the open item in one pane, back to the list column. */
  back: "Back to Home",
} as const;

/**
 * The list column's width while the page draws it beside the content pane: about a third of the
 * page, at most 380px. Set on the slot, so the column's loading state has it too.
 */
export const homeListColumnClass = "flex w-[34%] max-w-[380px] shrink-0 flex-col";

/** Props for {@link HomeView}. */
export interface HomeViewProps {
  /** The view a feature set with `home.setView`. */
  readonly view: Registered<HomeViewContribution>;
  /** The context of the feature that set it. */
  readonly context: WorkspaceContext;
  /** Home's sections, for the content pane while no item is open. */
  readonly sections: ReactNode;
  /** The page's name while the content pane loads: "Home". */
  readonly name: string;
  /** The window's tabs, whose open items the shell keeps (`PlaceOpenItems`). */
  readonly tabs: TabSet;
  /** The tab that shows Home, whose open item the page shares with the window's list column. */
  readonly tabId: string;
  /**
   * Whether the window's list column shows something other than Home's list from 900px: a view
   * other than Studio picked on the sidebar's switch, such as Files, or another rail entry's
   * places. The page then draws the list itself, beside the content pane.
   */
  readonly listInPage: boolean;
}

/**
 * Home's page with a feature's view (`shell.home-view`). From 900px the window's list column draws
 * the view's list (`PlaceListColumn`), so the page is the content pane alone; while that column
 * shows Files or another entry's places (`listInPage`), the page draws the list beside the pane,
 * on the framed sidebar, so the list is never missing. The shell keeps which
 * item is open for the tab, as it does for a place, so the two slots load apart and still agree,
 * and the open item stays when the window crosses 900px. A window under 900px shows one pane at a
 * time in the page: the list, or the open item under "Back to Home". A phone shows Home's sections
 * alone for now, until the phone's one-list Home is designed.
 */
export function HomeView(props: HomeViewProps) {
  const { view, context, sections, name, tabs, tabId } = props;
  const phone = usePresentation() === "phone";
  const { narrow, open, setOpen, column: listColumn, back } = useHomePanes(tabs, tabId);
  if (phone) return sections;
  const slot = { context, open, setOpen };
  // A section in the pane opens a chat there, as a row of the list does.
  const pane = (
    <HomeOpenChat value={setOpen}>
      <LoadedView<HomeContentPaneProps>
        view={view.contentPane}
        name={name}
        props={{ ...slot, sections }}
      />
    </HomeOpenChat>
  );
  // The pane names the page while it loads; the column says nothing, so "Loading Home" is said
  // once.
  const column = <LoadedView<HomeListColumnProps> view={view.listColumn} props={slot} />;
  if (!narrow && props.listInPage) {
    // The page already sits in the shell's `main`, so the pane is a plain framed panel.
    return (
      <SidebarFrame sidebar={<div className={homeListColumnClass}>{column}</div>}>
        <FramedPanel>{pane}</FramedPanel>
      </SidebarFrame>
    );
  }
  // The window's list column holds the list, and the shell's `main` is the framed panel: the pane
  // gets a column as tall as the page, as the framed panel gave it, so an open chat fills it.
  if (!narrow) return <div className="flex h-full min-h-0 min-w-0 flex-col">{pane}</div>;
  // The column stays drawn, only hidden, while an item is open: its rows are there to take the
  // focus back on "Back to Home", even where the column reads them before it draws them.
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div
        ref={listColumn}
        className={open === undefined ? "flex min-w-0 flex-1 flex-col" : "hidden"}
      >
        {column}
      </div>
      {open === undefined ? null : (
        <>
          <div ref={back} className="px-2 pt-2">
            <Button
              variant="ghost"
              size="sm"
              icon={<BackIcon />}
              onClick={() => setOpen(undefined)}
            >
              {homeViewWords.back}
            </Button>
          </div>
          {pane}
        </>
      )}
    </div>
  );
}

/** What can take the keyboard focus in the list column, for a column that draws no row. */
const focusable = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * The open item and the panes' focus. The item is the one the shell keeps for the tab's Home, which
 * the window's list column shares from 900px. In one pane the list column and the open item replace
 * each other, so the focused row or button would be hidden with them: the focus moves to "Back to
 * Home" when an item opens, as the Runs page's one pane does. When the item closes, the focus moves
 * to its row (the element with its `data-row-id`) while the column lists it, else to the first row,
 * else, while the column draws no row, to its first control.
 */
function useHomePanes(tabs: TabSet, tabId: string) {
  const narrow = useNarrow();
  const { open, setOpen: setOpenState } = usePlaceOpenItem(tabs, tabId, homeLocation.key);
  const column = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const setOpen = (id: string | undefined) => {
    // Only a pane change moves the focus; one open item after another keeps it in the pane.
    if (!narrow || (id === undefined) === (open === undefined)) return setOpenState(id);
    flushSync(() => setOpenState(id));
    if (id !== undefined) return back.current?.querySelector<HTMLElement>("button")?.focus();
    const list = column.current;
    if (list === null || open === undefined || focusRow(list, open)) return;
    const [first] = visibleRowIds(list);
    if (first !== undefined && focusRow(list, first)) return;
    list.querySelector<HTMLElement>(focusable)?.focus();
  };
  return { narrow, open, setOpen, column, back };
}
