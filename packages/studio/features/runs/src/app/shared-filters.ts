import { type AppFilters, noAppFilters } from "./app-filters.ts";

/**
 * The Runs page's filters (`runs.app-filters`), which the list and the page both read. From 900px
 * the window draws the list in its list column and the page beside it (`runs.list-column`): two
 * views with no parent of their own, so the filters are kept here, for the runs feed they both
 * show. Every view that reads them draws again on a change. Once no view reads them any more they
 * start over, so they last as long as the page does, as a view's own state would.
 */
export class SharedFilters {
  private value: AppFilters = noAppFilters;
  private readonly listeners = new Set<() => void>();

  /** The filters now. */
  get(): AppFilters {
    return this.value;
  }

  /** Changes the filters and tells every view that reads them; the same filters tell nobody. */
  set(next: AppFilters): void {
    if (Object.is(next, this.value)) return;
    this.value = next;
    for (const listener of [...this.listeners]) listener();
  }

  /** Calls `listener` on every change. Returns a function that stops the calls. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.value = noAppFilters;
    };
  }
}

const kept = new WeakMap<object, SharedFilters>();

/** The filters kept for `feed`, the runs feed the list and the page show; made the first time. */
export function sharedFiltersOf(feed: object): SharedFilters {
  const known = kept.get(feed);
  if (known !== undefined) return known;
  const made = new SharedFilters();
  kept.set(feed, made);
  return made;
}
