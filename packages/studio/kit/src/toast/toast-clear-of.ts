import { type RefObject, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { drawnParent } from "./toast-clear-of-focus.ts";
import { useToastStore } from "./toast-provider.tsx";
import type { ToastStore } from "./toast-store.ts";

/** The region's gap above the element it stays clear of. */
const GAP_PX = 8;

/** Where the region rests without one: `bottom-4`. */
const REST_PX = 16;

/**
 * Keeps the window's shown toasts above an element, such as a message box at the bottom of a
 * page, so a toast never covers its Send (`kit.toast-clear-of-box`). While the element is mounted
 * and a toast shows, the `ToastRegion` sits 8px above it; once it unmounts, the region goes back
 * to its place. On a phone the region keeps its own rules. Does nothing where the shell provides
 * no toast store.
 *
 * @example
 * const box = useRef<HTMLDivElement>(null);
 * useToastClearOf(box);
 * <div ref={box}>…</div>
 */
export function useToastClearOf(element: RefObject<HTMLElement | null>): void {
  const store = useToastStore();
  useEffect(() => {
    const held = element.current;
    if (store === null || held === null) {
      return;
    }
    return store.keepClearOf(held);
  }, [store, element]);
}

/**
 * For the ToastRegion: its `bottom` in px, 8px above the highest top among the elements the
 * store keeps clear of, or `null` while it rests at its place. `active` is whether a toast shows
 * on desktop. Measured before paint, and again whenever the wrapper or an element changes size.
 */
export function useToastLift(
  box: RefObject<HTMLElement | null>,
  store: ToastStore,
  active: boolean,
): number | null {
  const clearOf = useSyncExternalStore(store.subscribe, store.clearOf, store.clearOf);
  const [bottom, setBottom] = useState<number | null>(null);

  useLayoutEffect(() => {
    const region = box.current;
    const wrapper = region === null ? null : drawnParent(region);
    if (!active || wrapper === null || clearOf.length === 0) {
      setBottom(null);
      return;
    }
    const measure = () => setBottom(liftAbove(wrapper, clearOf));
    measure();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    for (const element of clearOf) {
      observer.observe(element);
    }
    return () => observer.disconnect();
  }, [box, clearOf, active]);

  return active ? bottom : null;
}

/** The `bottom` that keeps the region 8px above every drawn element, if more than its rest. */
function liftAbove(wrapper: HTMLElement, elements: readonly HTMLElement[]): number | null {
  const tops = elements
    .map((element) => element.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0)
    .map((rect) => rect.top);
  if (tops.length === 0) {
    return null;
  }
  const bottom = wrapper.getBoundingClientRect().bottom - Math.min(...tops) + GAP_PX;
  return bottom > REST_PX ? bottom : null;
}
