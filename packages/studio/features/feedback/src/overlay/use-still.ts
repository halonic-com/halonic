import type { FeedbackCapture } from "@halonicjs/app";
import { type RefObject, useEffect, useState } from "react";
import type { StillImage } from "./still.ts";

/** Where the window's crop is: on its way, drawn, or not to be had. */
export type StillState =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly still: StillImage }
  | { readonly kind: "failed" };

/**
 * The Send feedback dialog's crop, drawn on `canvas` once the shell gave it. Without one, such as
 * after two minutes, or on a canvas that can't draw, it is `failed`: the dialog then says so and
 * offers to send the text alone, so nothing typed is lost (Noah's design on HAL-19384). Given the
 * `kept` crop, as after Undo, it draws that and asks the shell for nothing. With `none`, for the
 * dialog without a screenshot, it asks the shell for nothing and stays `loading`.
 */
export function useStill(
  capture: FeedbackCapture,
  canvas: RefObject<HTMLCanvasElement | null>,
  kept?: StillImage,
  none = false,
): StillState {
  const [state, setState] = useState<StillState>(
    kept === undefined ? { kind: "loading" } : { kind: "ready", still: kept },
  );
  useEffect(() => {
    if (kept !== undefined || none) return;
    let current = true;
    capture
      .crop()
      .then((crop) => {
        if (current) setState({ kind: "ready", still: crop });
      })
      .catch((error: unknown) => {
        console.error("The dialog has no picture:", error);
        if (current) setState({ kind: "failed" });
      });
    return () => {
      current = false;
    };
  }, [capture, kept, none]);
  useEffect(() => {
    if (state.kind !== "ready" || canvas.current === null) return;
    try {
      drawStill(canvas.current, state.still);
    } catch (error) {
      console.error("The picture wasn't drawn:", error);
      setState({ kind: "failed" });
    }
  }, [state, canvas]);
  return state;
}

/** Draws the still at its own size; the canvas's CSS stretches it over its box or the window. */
export function drawStill(canvas: HTMLCanvasElement, still: StillImage): void {
  canvas.width = still.width;
  canvas.height = still.height;
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("The canvas has no 2D context.");
  const image = context.createImageData(still.width, still.height);
  image.data.set(still.rgba);
  context.putImageData(image, 0, 0);
}
