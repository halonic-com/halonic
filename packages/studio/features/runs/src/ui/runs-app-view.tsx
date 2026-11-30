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
import { appListWords } from "../app/app-run.ts";
import { listScrollAttribute } from "../app/runs-app-filters.tsx";
import { type ListFilter, RunsAppList } from "../app/runs-app-list.tsx";
import {
  type PaneWays,
  type RowActions,
  type RunItem,
  rowActions,
  runsPanes,
} from "../app/runs-panes.ts";
import { RefreshFailedLine } from "../load-failure.tsx";
import { RunPaneClose } from "../run-view/run-layout.tsx";
import { RunsTable, type TableFilter } from "./runs-table.tsx";
import { type AnnounceState, useAppFilters } from "./use-app-filters.tsx";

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

/** What the list column and the page both get. */
interface RunsFeedProps {
  readonly feed: AllRunsFeed;
  readonly engine: EngineWords;
  /** Opens a run's page in a new tab, for a Ctrl-click, Cmd-click or middle click on its row. */
  readonly openInNewTab?: (item: RunItem) => void;
  /** The clock for the day headings and today's summary; tests pass a fixed one. */
  readonly now?: () => Date;
  /** The user's IANA time zone; the system's by default. */
  readonly timeZone?: string;
}

/** Props for {@link RunsAppView}. */
export interface RunsAppViewProps extends RunsFeedProps {
  /** Draws an open run's page in the content pane; without it the pane stays on the runs table. */
  readonly runPane?: (item: RunItem, ways: PaneWays) => ReactNode;
  /**
   * The open run the window keeps for the tab (`PlaceSlotProps.open`), with `setOpen`. Without
   * `setOpen` the page keeps its own, as a page drawn outside a window does.
   */
  readonly open?: RunItem | undefined;
  readonly setOpen?: (item: RunItem | undefined) => void;
  /** Whether the window's list column shows the list, so the page draws the content pane alone. */
  readonly listInFrame?: boolean;
  /**
   * Reads how many runs a filter change left (`announcer.announceState`); absent in tests that
   * don't listen.
   */
  readonly announceState?: AnnounceState;
}

/**
 * The Runs page in the two-column layout (`runs.list-column`): the list column of the runs from
 * `runsFeedOf`, with one line per source that couldn't be read over the list, and beside it, past
 * a 1px line, the content pane: every run in a table (`runs.runs-table`) until a row opens a run,
 * then that run. From 900px the window draws the list column (`listInFrame`), so the page is the
 * content pane alone. Beside the list, the run's ✕ closes it. In one pane, a phone or a narrow
 * window, the list shows until a run opens, then the run with "Back to Runs", and the focus moves
 * with them.
 * One set of filters (`runs.app-filters`) drives the list and the table, wherever the list is
 * drawn, and stays while runs open and close.
 */
export function RunsAppView(props: RunsAppViewProps) {
  const { feed, engine, runPane, openInNewTab, listInFrame = false, announceState } = props;
  const { now = () => new Date(), timeZone = systemTimeZone() } = props;
  const state = useFeedState(feed);
  const [open, setOpen] = useOpenRun(props);
  const { opened, markOpened } = useOpenedRuns(open);
  const { onePane, listColumn, pane, show, close } = useRunsPanes(open, setOpen, listInFrame);
  const panes = runsPanes(onePane, open);
  const filtering = useAppFilters(feed, state, announceState);
  const actions = rowActions(state.rows, {
    markOpened,
    show,
    ...(openInNewTab === undefined ? {} : { openInNewTab }),
  });
  return (
    <div className="flex h-full min-h-0 w-full">
      {panes.list && !listInFrame ? (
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
          <RunsListBody
            state={state}
            engine={engine}
            opened={opened}
            open={open}
            actions={actions}
            now={now()}
            timeZone={timeZone}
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
            <PaneTable
              table={filtering.tableProps}
              state={state}
              actions={actions}
              now={now()}
              timeZone={timeZone}
              listInFrame={listInFrame}
            />
          ) : (
            // Beside the list the run's header has ✕ to close it; in one pane, Back to Runs does.
            <RunPaneClose close={onePane ? undefined : close}>
              {runPane(open, { show, close })}
            </RunPaneClose>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** The content pane's runs table while no run is open. */
function PaneTable({
  table,
  state,
  actions,
  now,
  timeZone,
  listInFrame,
}: {
  /** The runs the filters let through, and what the table says while a filter is on. */
  readonly table: {
    readonly rows: AllRunsFeedState["rows"];
    readonly filtered?: TableFilter;
  };
  readonly state: AllRunsFeedState;
  readonly actions: RowActions;
  readonly now: Date;
  readonly timeZone: string;
  readonly listInFrame: boolean;
}) {
  return (
    <>
      {/* The list's heading sits in the window's column, outside the page's `main`, so the page
          keeps the one `h1` for screen readers, as the Inbox's pane does. */}
      {listInFrame ? <h1 className="sr-only">{appListWords.title}</h1> : null}
      <RunsTable
        {...table}
        now={now}
        timeZone={timeZone}
        loaded={state.loaded}
        failed={readFailed(state)}
        onOpen={actions.onOpen}
        {...(actions.onOpenInNewTab === undefined
          ? {}
          : { onOpenInNewTab: actions.onOpenInNewTab })}
      />
    </>
  );
}

/** Props for {@link RunsListColumnView}. */
export interface RunsListColumnViewProps extends RunsFeedProps {
  /** The open run the window keeps for the tab, which the page beside the column shows. */
  readonly open: RunItem | undefined;
  readonly setOpen: (item: RunItem | undefined) => void;
}

/**
 * The Runs page's list in the window's list column (`runs.list-column`): what a row opens shows in
 * the page beside it, which shares the open run through the window, and the filters through
 * `sharedFiltersOf`. The list is its own scroll area in the column, so the filters' head sticks
 * at its top and its hairline follows the list's scroll; the page reads the filter changes out.
 */
export function RunsListColumnView(props: RunsListColumnViewProps) {
  const { feed, engine, open, setOpen, openInNewTab } = props;
  const { now = () => new Date(), timeZone = systemTimeZone() } = props;
  const state = useFeedState(feed);
  const { opened, markOpened } = useOpenedRuns(open);
  // The window's list column is on the frame's colour, so the filters' head is too.
  const filtering = useAppFilters(feed, state, undefined, "frame");
  const actions = rowActions(state.rows, {
    markOpened,
    show: setOpen,
    ...(openInNewTab === undefined ? {} : { openInNewTab }),
  });
  return (
    <div
      data-part="runs-list"
      {...{ [listScrollAttribute]: "" }}
      className="@container flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto px-2"
    >
      <RunsListBody
        state={state}
        engine={engine}
        opened={opened}
        open={open}
        actions={actions}
        now={now()}
        timeZone={timeZone}
        {...filtering.listProps}
      />
    </div>
  );
}

/** The list column's lines for what couldn't be read, then the runs. */
function RunsListBody({
  state,
  engine,
  opened,
  open,
  actions,
  now,
  timeZone,
  filter,
}: {
  readonly state: AllRunsFeedState;
  readonly engine: EngineWords;
  readonly opened: ReadonlySet<string>;
  readonly open: RunItem | undefined;
  readonly actions: RowActions;
  readonly now: Date;
  readonly timeZone: string;
  /** The filters' head and the runs they let through; none once there are no runs at all. */
  readonly filter?: ListFilter;
}) {
  return (
    <>
      {state.error === undefined ? null : (
        <RefreshFailedLine what={allRunsWords.sourcesFailed} error={state.error} engine={engine} />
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
        now={now}
        timeZone={timeZone}
        selected={open?.id}
        {...actions}
        {...(filter === undefined ? {} : { filter })}
      />
    </>
  );
}

/** The system's IANA time zone. */
function systemTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** The feed's state, drawn again after each read. */
function useFeedState(feed: AllRunsFeed): AllRunsFeedState {
  const subscribe = useCallback((listener: () => void) => feed.subscribe(listener), [feed]);
  return useSyncExternalStore(subscribe, () => feed.state);
}

/** The window's open run where it keeps one for the page, else the page's own. */
function useOpenRun(
  props: RunsAppViewProps,
): readonly [RunItem | undefined, (item: RunItem | undefined) => void] {
  const [own, setOwn] = useState<RunItem | undefined>(undefined);
  return props.setOpen === undefined ? [own, setOwn] : [props.open, props.setOpen];
}

/**
 * The rows the person has opened, which leave Failed (`runs.run-groups`): those a click marks,
 * an agent's run too, and every run that opens in the pane, from the list, the table or the run
 * page, wherever the list is drawn.
 */
function useOpenedRuns(open: RunItem | undefined) {
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set());
  const markOpened = useCallback(
    (id: string) => setOpened((current) => (current.has(id) ? current : new Set(current).add(id))),
    [],
  );
  const openId = open?.id;
  useEffect(() => {
    if (openId !== undefined) markOpened(openId);
  }, [openId, markOpened]);
  return { opened, markOpened };
}

/** Whether listing the sources, or a source's last read, failed. */
function readFailed(state: AllRunsFeedState): boolean {
  return state.error !== undefined || state.failures.length > 0;
}

/**
 * The panes' focus. In one pane the list and the run replace each other, so the focused row or
 * button would go with them: the focus moves to "Back to Runs" when a run opens, as the
 * Messenger's one pane does, and to the run page's first button when a row of the runs table
 * opens it, as the table goes. When a run closes, by Back, by the run's ✕ or by **Go to Runs** on
 * its page, the pressed button goes with it in either layout, so the focus moves to the list, the
 * page's own or the window's: to the run's row while it's listed, else to the first row. While the
 * window draws the list, the page is never one pane.
 */
function useRunsPanes(
  open: RunItem | undefined,
  setOpen: (item: RunItem | undefined) => void,
  listInFrame: boolean,
) {
  // The shell says a phone is narrow too.
  const onePane = useNarrow() && !listInFrame;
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
    const list = listColumn.current ?? document.querySelector('[data-part="runs-list"]');
    const rows = [...(list?.querySelectorAll<HTMLElement>("[data-row-id]") ?? [])];
    const row = rows.find((each) => each.getAttribute("data-row-id") === closed) ?? rows[0];
    row?.querySelector<HTMLElement>('[role="gridcell"]')?.focus();
  };
  return { onePane, listColumn, pane, show, close };
}
