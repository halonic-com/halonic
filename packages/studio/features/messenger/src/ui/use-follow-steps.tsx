import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { reportMotion } from "./load-states.tsx";

/** How close to the end still counts as at the end, as in the chat (motion 3). */
const nearEndPx = 24;

/** A new step's fade (HAL-18568 revision 1, P6.3): 120 ms, with no rise. */
const stepFadeMs = 120;

/** Whether the list follows its newest step, and the way back to it once it doesn't. */
export interface FollowSteps {
  /** The person scrolled up while steps came: **Jump to newest ↓** shows. */
  readonly behind: boolean;
  readonly toNewest: () => void;
}

/**
 * Keeps a run's list of steps at its newest step while steps come (P6.3): the list opens at the
 * end and jumps to each new step, never scrolling smoothly, and each new step fades in over 120 ms
 * with no rise, or at once with reduced motion (P6.20). Scrolled up, it stops following and
 * `behind` turns on, for **Jump to newest ↓**. The list scrolls inside the panel's body, so that
 * is where it listens.
 */
export function useFollowSteps(
  list: RefObject<HTMLOListElement | null>,
  count: number,
): FollowSteps {
  const [behind, setBehind] = useState(false);
  const following = useRef(true);
  const shown = useRef<number | undefined>(undefined);

  const toNewest = useCallback(() => {
    const body = scrollerOf(list.current);
    following.current = true;
    setBehind(false);
    if (body !== null) body.scrollTop = body.scrollHeight;
  }, [list]);

  useEffect(() => {
    const body = scrollerOf(list.current);
    if (body === null) return;
    const onScroll = () => {
      following.current = body.scrollHeight - body.scrollTop - body.clientHeight <= nearEndPx;
      if (following.current) setBehind(false);
    };
    body.addEventListener("scroll", onScroll);
    return () => body.removeEventListener("scroll", onScroll);
  }, [list]);

  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = count;
    const element = list.current;
    if (element === null) return;
    if (before === undefined) return toNewest();
    if (count <= before) return;
    fadeIn([...element.children].slice(before - count));
    if (following.current) toNewest();
    else setBehind(true);
  }, [list, count, toNewest]);

  return { behind, toNewest };
}

/** The panel's body, which scrolls the list. */
function scrollerOf(list: HTMLElement | null): HTMLElement | null {
  return list?.closest<HTMLElement>("[data-activity-body]") ?? null;
}

function fadeIn(rows: readonly Element[]): void {
  if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true) return;
  for (const row of rows) {
    if (!(row instanceof HTMLElement) || typeof row.animate !== "function") continue;
    row
      .animate([{ opacity: 0 }, { opacity: 1 }], { duration: stepFadeMs, easing: "ease-out" })
      .finished.catch(reportMotion);
  }
}
