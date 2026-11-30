import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { reportMotion } from "./load-states.tsx";

/** How close to the end still counts as at the end, as in the chat (motion 3). */
const nearEndPx = 24;

/** A new step's fade (HAL-18568 revision 1, P6.3): 120 ms, with no rise. */
const stepFadeMs = 120;

/** Whether the list follows its newest step, and the way back to it once it doesn't. */
export interface FollowSteps {
  /** The person scrolled up from the end: **Jump to newest ↓** shows. */
  readonly behind: boolean;
  readonly toNewest: () => void;
}

/**
 * Keeps a run's list of steps at its newest step (P6.3): the list opens at the end and jumps to
 * each new step, never scrolling smoothly, and each new step fades in over 120 ms with no rise, or
 * at once with reduced motion (P6.20). While it follows, it also keeps the end as the list grows
 * without a new step: a thought's **Show all** appears a render later, and a thought still being
 * written gets longer between reads. Only the person's own scrolls decide whether it follows:
 * scrolled up from the end, it stops, and `behind` turns on for **Jump to newest ↓** at once, also
 * on an ended run's list (HAL-18567 review). The list scrolls inside the panel's body, so that is
 * where it listens.
 */
export function useFollowSteps(
  list: RefObject<HTMLOListElement | null>,
  count: number,
): FollowSteps {
  const [behind, setBehind] = useState(false);
  const following = useRef(true);
  // Where the hook last put the body itself: a scroll event that lands there is its own jump, even
  // when the list grew before the event came, so it never turns following off.
  const jumpedTo = useRef<number | undefined>(undefined);
  const shown = useRef<number | undefined>(undefined);

  const toEnd = useCallback(() => {
    const body = scrollerOf(list.current);
    if (body === null) return;
    body.scrollTop = body.scrollHeight;
    jumpedTo.current = body.scrollTop;
  }, [list]);

  const toNewest = useCallback(() => {
    following.current = true;
    setBehind(false);
    toEnd();
  }, [toEnd]);

  useEffect(() => {
    const body = scrollerOf(list.current);
    if (body === null) return;
    const onScroll = () => {
      if (body.scrollTop === jumpedTo.current) return;
      jumpedTo.current = undefined;
      following.current = body.scrollHeight - body.scrollTop - body.clientHeight <= nearEndPx;
      setBehind(!following.current);
    };
    body.addEventListener("scroll", onScroll);
    return () => body.removeEventListener("scroll", onScroll);
  }, [list]);

  useEffect(() => {
    const element = list.current;
    // jsdom has no ResizeObserver; a new step still jumps to the end there.
    if (element === null || typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(() => {
      if (following.current) toEnd();
    });
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [list, toEnd]);

  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = count;
    const element = list.current;
    if (element === null) return;
    if (before === undefined) return toEnd();
    if (count <= before) return;
    fadeIn([...element.children].slice(before - count));
    if (following.current) toEnd();
  }, [list, count, toEnd]);

  return { behind, toNewest };
}

/** The panel's body, which scrolls the list. */
function scrollerOf(list: HTMLElement | null): HTMLElement | null {
  return list?.closest<HTMLElement>("[data-activity-body]") ?? null;
}

/** Fades new rows in with the theme's `--ease-enter`, as the approved motion table says. */
function fadeIn(rows: readonly Element[]): void {
  if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true) return;
  for (const row of rows) {
    if (!(row instanceof HTMLElement) || typeof row.animate !== "function") continue;
    const easing = getComputedStyle(row).getPropertyValue("--ease-enter").trim() || "ease-out";
    row
      .animate([{ opacity: 0 }, { opacity: 1 }], { duration: stepFadeMs, easing })
      .finished.catch(reportMotion);
  }
}
