import { type RefObject, useLayoutEffect, useState } from "react";

/** A measured width in pixels, `undefined` before the first measure, `"unmeasured"` where none can. */
export type ElementWidth = number | "unmeasured" | undefined;

/**
 * The width `element` is drawn at, followed as it changes: the window resizing, the list column's
 * edge moving. `undefined` before it was measured, and `"unmeasured"` where the browser has no
 * `ResizeObserver`. The shell keeps its own for the item page; features can't reach it.
 */
export function useElementWidth(element: RefObject<HTMLElement | null>): ElementWidth {
  const [width, setWidth] = useState<ElementWidth>(
    typeof ResizeObserver === "undefined" ? "unmeasured" : undefined,
  );
  useLayoutEffect(() => {
    const target = element.current;
    if (target === null || typeof ResizeObserver === "undefined") {
      return;
    }
    // Measured before the browser paints, so a narrow pane never shows the canvas for a frame.
    setWidth(target.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) {
        setWidth(entry.contentRect.width);
      }
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [element]);
  return width;
}
