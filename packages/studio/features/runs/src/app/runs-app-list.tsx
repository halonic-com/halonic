import {
  Button,
  List,
  ListColumnHeader,
  type ListHeadingTone,
  type ListRow,
  useFormatLocale,
} from "@halonicjs/studio-kit";
import type { ReactNode } from "react";
import {
  type GroupedRun,
  type RunGroup,
  type RunGroupsContext,
  runGroups,
  runsByDay,
  todaySummary,
} from "../list/run-groups.ts";
import { type AppRun, appListWords, rowCostParts, rowTimeWords, summaryWords } from "./app-run.ts";
import { RunTile } from "./run-tile.tsx";

/** The list under its filters (`runs.app-filters`). */
export interface ListFilter {
  /** The filters' head, which sits under the summary line. */
  readonly head: ReactNode;
  /** The runs the filters let through. */
  readonly shown: readonly AppRun[];
  /** Whether a status chip is on, so the shown runs sit under day headings, not the groups. */
  readonly byDay: boolean;
  /** What stands in for the rows when the filters leave none. */
  readonly noMatch: ReactNode | undefined;
}

/** Props for {@link RunsAppList}. */
export interface RunsAppListProps {
  /** Every run of every connected workspace and team. */
  readonly runs: readonly AppRun[];
  /** The runs the user has opened, whose failures have left Failed. */
  readonly opened: ReadonlySet<string>;
  readonly now: Date;
  /** The user's IANA time zone. */
  readonly timeZone: string;
  /** The run open in the pane, whose row is marked as the current one. */
  readonly selected: string | undefined;
  /** Opens a run, for a row's click and Enter. */
  readonly onOpen: (id: string) => void;
  /** Opens a run in a new tab, for a row's Ctrl-click, Cmd-click or middle click. */
  readonly onOpenInNewTab?: (id: string) => void;
  /**
   * Opens the Costs view, from the summary line. Without it the summary line
   * shows no **Costs ›** button, so it never offers a view that isn't there.
   */
  readonly onCosts?: () => void;
  /** The filters' head and what they let through; without it every run shows in its group. */
  readonly filter?: ListFilter;
}

/**
 * The Runs app's list column (`runs.app-list`): "Runs" with how many are
 * running, the summary line, with **Costs ›** when `onCosts` is given, then
 * the runs grouped Needs you, Failed, Running, then by day, in the Messenger
 * and Inbox list look. Each row leads with what ran as a tile with its
 * state's corner dot, then three lines (HAL-18594 rev 3): what ran and the
 * time, the run's line, and where it runs with its cost under the time. ↑ ↓
 * pass over the rows; a click or Enter opens one.
 *
 * Under a filter (`runs.app-filters`) the summary still counts every run; the filters' head sits
 * under it, and every run's group stays as it is with only the runs the filter lets through, or,
 * with a status chip on, those runs sit under their days.
 */
export function RunsAppList({
  runs,
  opened,
  now,
  timeZone,
  selected,
  onOpen,
  onOpenInNewTab,
  onCosts,
  filter,
}: RunsAppListProps) {
  const summary = todaySummary(runs, { now, timeZone });
  const groups = listGroups(runs, filter, { opened, now, timeZone });
  const locale = useFormatLocale();
  return (
    <section aria-labelledby="runs-app-title" className="flex min-w-0 flex-col gap-3">
      {/* The same header as over the Inbox's list (`runs.list-header`, HAL-22137). The column pads
          its rows 8px, so the header reaches out to the column's edges, as the filters' head does:
          the title then sits 20px in, where the Inbox's does. */}
      <div className="-mx-2">
        <ListColumnHeader
          id="runs-app-title"
          title={appListWords.title}
          detail={summary.running === 0 ? undefined : appListWords.running(summary.running)}
          line={
            <>
              {summaryWords(summary)}
              {onCosts === undefined ? null : (
                <Button variant="ghost" size="sm" onClick={onCosts}>
                  {`${appListWords.costs} ›`}
                </Button>
              )}
            </>
          }
        />
      </div>
      {filter?.head}
      {filter?.noMatch ?? (
        <List
          label={appListWords.title}
          groups={groups.map((group) => ({
            id: group.kind === "day" ? `day-${group.heading}` : group.kind,
            heading: { name: group.heading, ...headingTone(group.kind) },
            rows: group.runs.map((run) =>
              appRow(run, group.kind === "day", { now, timeZone, locale }),
            ),
          }))}
          groupHeadingLevel={2}
          onOpen={onOpen}
          {...(onOpenInNewTab === undefined ? {} : { onOpenInNewTab })}
          {...(selected === undefined ? {} : { current: selected })}
        />
      )}
    </section>
  );
}

/**
 * The list's groups. Every run is grouped before the filter keeps the shown ones, since a run's
 * group can hang on runs the filter hides: a failure a later success made good stays under its
 * day. A group the filter empties goes. With a status chip on, the shown runs go under their days.
 */
function listGroups(
  runs: readonly AppRun[],
  filter: ListFilter | undefined,
  context: RunGroupsContext,
): RunGroup<AppRun>[] {
  if (filter === undefined) return runGroups(runs, context);
  if (filter.byDay) return runsByDay(filter.shown, context);
  const shown = new Set(filter.shown.map((run) => run.id));
  return runGroups(runs, context)
    .map((group) => ({ ...group, runs: group.runs.filter((run) => shown.has(run.id)) }))
    .filter((group) => group.runs.length > 0);
}

/** Needs you in the needs-you violet and Failed in `danger`; the other headings as the List draws them. */
function headingTone(kind: RunGroup<AppRun>["kind"]): { tone?: ListHeadingTone } {
  if (kind === "needs-you") return { tone: "warning" };
  if (kind === "failed") return { tone: "danger" };
  return {};
}

/**
 * A run as a List row: its tile, what ran with the time, its line, and where it runs with its
 * cost. The state is the tile's corner dot for the eye and the label's word for a screen reader.
 */
function appRow(
  run: AppRun,
  underDay: boolean,
  clock: { now: Date; timeZone: string; locale: string | undefined },
): ListRow {
  return {
    id: run.id,
    title: run.title,
    titleEnd: rowTimeWords(run, clock.now, clock.timeZone, clock.locale, underDay),
    meta: run.line,
    under: <WhereLine run={run} />,
    avatar: <RunTile by={run.by} phase={run.phase} />,
    // Not the kit's error look: it gives the row's end to the reason, and every row keeps its cost.
    label: run.label,
  };
}

/**
 * The row's third line: where it runs, and its cost right-aligned under the time. The cost gets
 * its whole width while it fits and the place is cut; in a column too narrow for it, such as
 * "10,080 tokens so far" at 208px, the cost wraps instead of running past the row's edge.
 */
function WhereLine({ run }: { readonly run: AppRun }) {
  const cost = rowCostParts(run.cost, isGoing(run));
  return (
    <span
      data-part="where-line"
      className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,max-content)] items-baseline text-small text-fg-muted"
    >
      <span className="truncate">{run.where}</span>
      {cost === undefined ? null : (
        <span data-part="cost" className="min-w-0 ps-3 text-end tabular-nums wrap-anywhere">
          {cost.amount === undefined ? null : <span className="text-fg">{cost.amount}</span>}
          {cost.rest}
        </span>
      )}
    </span>
  );
}

/** Whether the run is still going, so its cost is "so far". */
function isGoing(run: GroupedRun): boolean {
  return run.phase === "running" || run.phase === "needs-you";
}
