import type { FeedbackCapture } from "@halonicjs/app";

/** Ends the feedback; a shell that can't says why in the console, since the page has nowhere else. */
export function endFeedback(capture: FeedbackCapture): void {
  capture.end().catch((error: unknown) => {
    console.error("The feedback didn't end:", error);
  });
}

/**
 * The small windows' "Send without a screenshot": the shell closes them and shows the Send feedback
 * dialog without a crop in the Studio window where the shortcut was pressed. When it can't, such as
 * once that window closed, it says why in the console and the feedback ends, so the small window
 * doesn't stay open with a button that does nothing.
 */
export function sendWithoutScreenshot(capture: FeedbackCapture): void {
  capture.sendWithoutScreenshot().catch((refusal: unknown) => {
    console.error("The feedback can't be sent without a screenshot:", refusal);
    endFeedback(capture);
  });
}
