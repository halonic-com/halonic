import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Rect } from "../crop.ts";
import { type FeedbackIpc, feedbackCommands } from "../feedback-ipc.ts";
import { readStill, type StillImage } from "./still.ts";
import { drawStill } from "./use-still.ts";

/**
 * The whole still the shell took at the press (`plugin:feedback|still`), once it came. Without
 * one the box shows the live app, as it did before, so nothing is lost but the frozen look.
 */
export function useWholeStill(ipc: FeedbackIpc): StillImage | undefined {
  const [still, setStill] = useState<StillImage>();
  useEffect(() => {
    let current = true;
    ipc
      .invoke(feedbackCommands.still)
      .then((answer) => {
        if (current) setStill(readStill(answer));
      })
      .catch((error: unknown) => {
        console.error("The overlay has no still to show in the box:", error);
      });
    return () => {
      current = false;
    };
  }, [ipc]);
  return still;
}

/**
 * The still inside the box being drawn, so the box shows what the crop will hold: a menu the
 * overlay closed as it opened shows there as it was at the press (`feedback.overlay`, Sofia's
 * row B8 on HAL-20245). It covers the window, as the still does, and is clipped to the box.
 */
export function FrozenBox({ still, box }: { readonly still: StillImage; readonly box: Rect }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (canvas.current === null) return;
    try {
      drawStill(canvas.current, still);
    } catch (error) {
      console.error("The still in the box wasn't drawn:", error);
    }
  }, [still]);
  return (
    <canvas
      ref={canvas}
      // No role: a bare canvas is left out of the accessibility tree, as this copy of the screen
      // should be; the overlay's own name says what to do.
      className="absolute inset-0 size-full"
      data-feedback-frozen=""
      style={{ clipPath: boxClip(box) }}
    />
  );
}

/** Only `box` of the window, in CSS pixels. */
function boxClip(box: Rect): string {
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  return `polygon(${box.x}px ${box.y}px, ${right}px ${box.y}px, ${right}px ${bottom}px, ${box.x}px ${bottom}px)`;
}
