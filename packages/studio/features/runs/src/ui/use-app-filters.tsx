import { useCallback, useRef, useSyncExternalStore } from "react";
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
import { type FiltersGround, NoMatchLine, RunsAppFilters } from "../app/runs-app-filters.tsx";
import type { ListFilter } from "../app/runs-app-list.tsx";
import { sharedFiltersOf } from "../app/shared-filters.ts";
import { useAnnounceWhenFiltersChange } from "../list/use-filter-announcement.ts";
import type { TableFilter } from "./runs-table.tsx";

/** Reads how many runs a filter change left (`announcer.announceState`). */
export type AnnounceState = (key: string, text: string) => void;

/**
 * The Runs page's one set of filters (`runs.app-filters`), shared by the list and the page however
 * the window draws them: the runs they let through, the head and what the list shows under it,
 * and what the table says. No head shows once every source has answered with no run at all.
 * **Clear filters** turns every filter off and puts the focus in the text filter, which is in the
 * window's list column while the window draws the list. Only the view that passes `announceState`
 * reads a change, once it settles, so a change is heard once. The head takes the ground of the
 * column it sits in.
 */
export function useAppFilters(
  feed: AllRunsFeed,
  state: AllRunsFeedState,
  announceState: AnnounceState | undefined,
  ground: FiltersGround = "surface",
) {
  const [filters, setFilters] = useSharedFilters(feed);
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
    const text =
      textRef.current ??
      document.querySelector<HTMLInputElement>('[data-part="runs-filter-text"] input');
    text?.focus();
  };
  const nothing = noMatch(state.rows, filters);
  const head = (
    <RunsAppFilters
      rows={state.rows}
      filters={filters}
      onChange={setFilters}
      textRef={textRef}
      ground={ground}
    />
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
    // Spread onto the list and the table, so a view draws them without a branch each.
    listProps: { filter: listFilter },
    tableProps: isFiltered(filters) ? { rows: shown, filtered: tableFilter } : { rows: shown },
  };
}

/** As `useState`, over the filters kept for `feed`. */
function useSharedFilters(feed: AllRunsFeed) {
  const shared = sharedFiltersOf(feed);
  const filters = useSyncExternalStore(
    useCallback((listener) => shared.subscribe(listener), [shared]),
    () => shared.get(),
  );
  const setFilters = useCallback((next: AppFilters) => shared.set(next), [shared]);
  return [filters, setFilters] as const;
}
