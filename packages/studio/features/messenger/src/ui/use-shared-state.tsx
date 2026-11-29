import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { SharedState } from "./shared-state.ts";

/** As `useState`, over a {@link SharedState}: the value now, and how to change it. */
export function useShared<T>(
  shared: SharedState<T>,
): readonly [T, (change: (last: T) => T) => void] {
  const value = useSyncExternalStore(
    useCallback((listener) => shared.subscribe(listener), [shared]),
    () => shared.get(),
  );
  const set = useCallback((change: (last: T) => T) => shared.set(change), [shared]);
  return [value, set];
}

/**
 * Whether this view reads the chats, with `pages` the count of pages that read them now: a page
 * always does. The list in the window's column leaves the reading to a page, and reads only while
 * there is none, as on a place Messenger's entry holds (`shell.list-column-sections`). It looks
 * once the views drawn with it have said they read, so a list drawn together with its page never
 * reads.
 */
export function useReads(pages: SharedState<number>, page: boolean): boolean {
  const [count, setCount] = useShared(pages);
  const [looked, setLooked] = useState(false);
  useEffect(() => {
    setLooked(true);
    if (!page) return;
    setCount((last) => last + 1);
    // Never under none: the count starts over when the last view goes, before this runs.
    return () => setCount((last) => Math.max(0, last - 1));
  }, [page, setCount]);
  return page || (looked && count === 0);
}
