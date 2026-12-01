import { useSyncExternalStore } from "react";

/** The same query as the kit's `touch:` variant. */
const coarseQuery = "(pointer: coarse)";

/** A window without `matchMedia`, such as a test's, has a fine pointer. */
function coarseList(): MediaQueryList | undefined {
  return typeof window.matchMedia === "function" ? window.matchMedia(coarseQuery) : undefined;
}

/** A list without `addEventListener` (Safari before 14, a test's stand-in) never says it changed. */
function subscribe(onChange: () => void): () => void {
  const list = coarseList();
  if (list === undefined || typeof list.addEventListener !== "function") return () => undefined;
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

/**
 * True on a touch screen, where nothing is hovered: a chat row's **Mark as read** or **Mark as
 * unread** would then only show on the row that kept focus, over its time (HAL-22593).
 */
export function useCoarsePointer(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => coarseList()?.matches ?? false,
    () => false,
  );
}
