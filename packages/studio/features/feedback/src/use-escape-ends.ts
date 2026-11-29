import type { FeedbackCapture } from "@halonicjs/app";
import { useEffect } from "react";
import { endFeedback } from "./end-feedback.ts";

/** Ends the feedback when Esc is pressed anywhere in the window, as every feedback window does. */
export function useEscapeEnds(capture: FeedbackCapture): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") endFeedback(capture);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [capture]);
}
