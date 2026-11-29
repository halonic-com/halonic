import { useCallback, useEffect, useSyncExternalStore } from "react";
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
 * What the page read, for the list in the window's column too: the page (`reads`) hands over its
 * `own` on every change, and the list takes that instead of reading it a second time. A view
 * drawn alone keeps its own.
 */
export function useHandedOver<T>(shared: SharedState<T | undefined>, own: T, reads: boolean): T {
  const [handed, setHanded] = useShared(shared);
  useEffect(() => {
    if (reads) setHanded(() => own);
  }, [own, reads, setHanded]);
  return reads ? own : (handed ?? own);
}
