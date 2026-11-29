import type { FeedbackCapture } from "@halonicjs/app";

/** Ends the feedback; a shell that can't says why in the console, since the page has nowhere else. */
export function endFeedback(capture: FeedbackCapture): void {
  capture.end().catch((error: unknown) => {
    console.error("The feedback didn't end:", error);
  });
}
