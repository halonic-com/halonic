import { BackIcon, Button, useNarrow } from "@halonicjs/studio-kit";
import { listColumnClass } from "@halonicjs/studio-kit/list-column";
import type { EngineWords } from "@halonicjs/studio-shell";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import type { AllRunsFeed, AllRunsFeedState } from "../app/all-runs-feed.ts";
import {
  type AppFilters,
  appFilterChangeText,
  filterAppRuns,
  isFiltered,
  noAppFilters,
  noMatch,
} from "../app/app-filters.ts";
import { listScrollAttribute, NoMatchLine, RunsAppFilters } from "../app/runs-app-filters.tsx";
import { type ListFilter, RunsAppList } from "../app/runs-app-list.tsx";
import { type PaneWays, type RunItem, rowActions, runsPanes } from "../app/runs-panes.ts";
import { useAnnounceWhenFiltersChange } from "../list/use-filter-announcement.ts";
import { RefreshFailedLine } from "../load-failure.tsx";
import { RunsTable, type TableFilter } from "./runs-table.tsx";

/** The lines over the list when a source couldn't be read (decided by the team on HAL-18749). */
export const allRunsWords = {
  sourceFailed: (name: string) => `Couldn't refresh the runs of ${name}`,
  sourcesFailed: "Couldn't list your workspaces and teams",
} as const;

/**
 * The content pane's way back in one pane (`runs.list-column`). "Back to Runs" is the shell's
 * back link's wording (HAL-8433).
 */
export const runPaneWords = {
  back: "Back to Runs",
} as const;

/** Props for {@link RunsAppView}. */
export interface RunsAppViewProps {
  readonly feed: AllRunsFeed;
  readonly engine: EngineWords;
  /** Draws an open run's page in the content pane; without it the pane stays on the runs table. */
  readonly runPane?: (item: RunItem, ways: PaneWays) => ReactNode;
  /** Opens a run's page in a new tab, for a Ctrl-click, Cmd-click or middle click on its row. */
  readonly openInNewTab?: (item: RunItem) => void;
  /**
   * Tells the shell the run the content pane shows, or `null` once it shows none, so the status
   * bar follows it (`shell.page-item`): the context's `setPageItem`.
   */
  readonly setPageItem?: (item: RunItem | null) => void;
  /** The clock for the day headings and today's summary; tests pass a fixed one. */
  readonly now?: () => Date;
  /** The user's IANA time zone; the system's by default. */
  readonly timeZone?: string;
  /**
   * Reads how many runs a filter change left (`announcer.announceState`); absent in tests that
   * don't listen.
   */
  readonly announceState?: (key: string, text: string) => void;
}

/**
 * The Runs page in the two-column layout (`runs.list-column`): the list column of every
 * workspace's and team's runs from `AllRunsService`, with one line per source that couldn't be
 * read over the list, and beside it, past a 1px line, the content pane: every run in a table
 * (`runs.runs-table`) until a row opens a run, then that run.
 * In one pane, a phone or a narrow window, the list shows until a run opens, then the run with
 * "Back to Runs", and the focus moves with them.
 * One set of filters (`runs.app-filters`) drives the list column and the table, and stays while
 * runs open and close.
 */
export function RunsAppView({
  feed,
  engine,
  runPane,
  openInNewTab,
  setPageItem,
  now = () => new Date(),
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  announceState,
}: RunsAppViewProps) {
  const subscribe = useCallback((listener: () => void) => feed.subscribe(listener), [feed]);
  const state = useSyncExternalStore(subscribe, () => feed.state);
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set());
  const { onePane, open, listColumn, pane, show, close } = useRunsPanes();
  const panes = runsPanes(onePane, open);
  useShownRun(open, runPane !== undefined, setPageItem);
  const filtering = useAppFilters(state, announceState);
  const actions = rowActions(state.rows, {
    // A run the user has opened leaves Failed (`runs.run-groups`).
    markOpened: (id) => setOpened((current) => new Set(current).add(id)),
    show,
    ...(openInNewTab === undefined ? {} : { openInNewTab }),
  });
  return (
    <div className="flex h-full min-h-0 w-full">
      {panes.list ? (
        <div
          ref={listColumn}
          data-part="list-column"
          {...{ [listScrollAttribute]: "" }}
          // The px-2 keeps the run cards' borders off the frame and the 1px line (design check,
          // HAL-20755). `@container` lets the filters' chips stick only in a column 304px or wider.
          className={
            onePane
              ? "@container flex min-w-0 flex-1 flex-col gap-2 overflow-y-auto px-2"
              : `@container ${listColumnClass} flex shrink-0 flex-col gap-2 overflow-y-auto border-e border-border px-2`
          }
        >
          {state.error === undefined ? null : (
            <RefreshFailedLine
              what={allRunsWords.sourcesFailed}
              error={state.error}
              engine={engine}
            />
          )}
          {state.failures.map((failure) => (
            <RefreshFailedLine
              key={failure.source.id}
              what={allRunsWords.sourceFailed(failure.source.name)}
              error={failure.error}
              engine={engine}
            />
          ))}
          <RunsAppList
            runs={state.rows}
            opened={opened}
            now={now()}
            timeZone={timeZone}
            selected={open?.id}
            {...actions}
            {...filtering.listProps}
          />
        </div>
      ) : null}
      {panes.run ? (
        <div
          ref={pane}
          data-part="run-pane"
          className="flex min-w-0 flex-1 flex-col overflow-y-auto"
        >
          {onePane ? (
            <div className="px-2 pt-2">
              <Button variant="ghost" size="sm" icon={<BackIcon />} onClick={close}>
                {runPaneWords.back}
              </Button>
            </div>
          ) : null}
          {open === undefined || runPane === undefined ? (
            <RunsTable
              {...filtering.tableProps}
              now={now()}
              timeZone={timeZone}
              loaded={state.loaded}
              failed={readFailed(state)}
              onOpen={actions.onOpen}
              {...(actions.onOpenInNewTab === undefined
                ? {}
                : { onOpenInNewTab: actions.onOpenInNewTab })}
            />
          ) : (
            runPane(open, { show, close })
          )}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Names the open run to the shell while the content pane draws it (`drawn`), so the status bar
 * follows it (`shell.page-item`), and `null` whenever it draws none, a fresh page too. No clear on
 * unmount: the shell drops the item when the tab leaves the place or closes.
 */
function useShownRun(
  open: RunItem | undefined,
  drawn: boolean,
  setPageItem: RunsAppViewProps["setPageItem"],
) {
  const shown = drawn ? open : undefined;
  useEffect(() => setPageItem?.(shown ?? null), [shown, setPageItem]);
}

/** Whether listing the sources, or a source's last read, failed. */
function readFailed(state: AllRunsFeedState): boolean {
  return state.error !== undefined || state.failures.length > 0;
}

/**
 * The page's one set of filters (`runs.app-filters`): the runs they let through, the head and
 * what the list column shows under it, and what the table says. No head shows once every source
 * has answered with no run at all. **Clear filters** turns every filter off and puts the focus in
 * the text filter. A filter change is read once it settles.
 */
function useAppFilters(
  state: AllRunsFeedState,
  announceState: ((key: string, text: string) => void) | undefined,
) {
  const [filters, setFilters] = useState<AppFilters>(noAppFilters);
  const textRef = useRef<HTMLInputElement>(null);
  useAnnounceWhenFiltersChange(
    JSON.stringify(filters),
    state.loaded ? appFilterChangeText(state.rows, filters) : undefined,
    announceState,
  );
  const shown = filterAppRuns(state.rows, filters);
  if (state.loaded && state.rows.length === 0) {
    return { listProps: {}, tableProps: { rows: shown } };
  }
  const onClear = () => {
    flushSync(() => setFilters(noAppFilters));
    textRef.current?.focus();
  };
  const nothing = noMatch(state.rows, filters);
  const head = (
    <RunsAppFilters rows={state.rows} filters={filters} onChange={setFilters} textRef={textRef} />
  );
  const listFilter: ListFilter = {
    head,
    shown,
    byDay: filters.status !== "all",
    noMatch:
      nothing === undefined ? undefined : <NoMatchLine noMatch={nothing} onClear={onClear} />,
  };
  const tableFilter: TableFilter = { total: state.rows.length, noMatch: nothing, onClear };
  return {
    // Spread onto the list and the table, so the page draws them without a branch each.
    listProps: { filter: listFilter },
    tableProps: isFiltered(filters) ? { rows: shown, filtered: tableFilter } : { rows: shown },
  };
}

/**
 * The open run and the panes' focus. In one pane the list and the run replace each other, so the
 * focused row or button would go with them: the focus moves to "Back to Runs" when a run opens,
 * as the Messenger's one pane does, and to the run page's first button when a row of the runs
 * table opens it, as the table goes. When a run closes, by Back or by **Go to Runs** on its page,
 * the pressed button goes with it in either layout, so the focus moves to the list: to the run's
 * row while it's listed, else to the first row.
 */
function useRunsPanes() {
  // The shell says a phone is narrow too.
  const onePane = useNarrow();
  const [open, setOpen] = useState<RunItem | undefined>(undefined);
  const listColumn = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const show = (item: RunItem) => {
    // A row of the runs table goes with the run's page coming in, as in one pane. Only the table:
    // when the open run's page opens a run on its own, the keyed page goes and the focus falls to
    // the page's body.
    const fromTable = open === undefined && pane.current?.contains(document.activeElement) === true;
    if (!onePane && !fromTable) return setOpen(item);
    flushSync(() => setOpen(item));
    pane.current?.querySelector<HTMLElement>("button")?.focus();
  };
  const close = () => {
    const closed = open?.id;
    flushSync(() => setOpen(undefined));
    const rows = [...(listColumn.current?.querySelectorAll<HTMLElement>("[data-row-id]") ?? [])];
    const row = rows.find((each) => each.getAttribute("data-row-id") === closed) ?? rows[0];
    row?.querySelector<HTMLElement>('[role="gridcell"]')?.focus();
  };
  return { onePane, open, listColumn, pane, show, close };
}
