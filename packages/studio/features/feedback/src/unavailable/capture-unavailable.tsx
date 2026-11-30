import type { FeedbackCapture } from "@halonicjs/app";
import { Button } from "@halonicjs/studio-kit";
import { endFeedback, sendWithoutScreenshot } from "../end-feedback.ts";
import { feedbackWords } from "../feedback-words.ts";
import { useEscapeEnds } from "../use-escape-ends.ts";

/** Props for {@link CaptureUnavailable}. */
export interface CaptureUnavailableProps {
  /** The capture, to close the window. */
  readonly capture: FeedbackCapture;
}

/**
 * The small window a press opens where no still can be taken yet, such as macOS before 14 or Linux
 * on Wayland (`feedback.unavailable`): it says so, and "Not now" or Esc closes it. "Send without a
 * screenshot", on the left as in the sketch on HAL-18562 §4, closes it and shows the Send feedback
 * dialog without a crop in the Studio window where the shortcut was pressed.
 */
export function CaptureUnavailable({ capture }: CaptureUnavailableProps) {
  useEscapeEnds(capture);
  return (
    <div className="fixed inset-0 flex flex-col justify-between gap-4 bg-app-panel p-6 text-fg">
      <p className="text-body">{feedbackWords.unavailable}</p>
      <div className="flex justify-between gap-2">
        <Button variant="ghost" onClick={() => sendWithoutScreenshot(capture)}>
          {feedbackWords.sendWithoutScreenshot}
        </Button>
        <Button variant="secondary" onClick={() => endFeedback(capture)}>
          {feedbackWords.notNow}
        </Button>
      </div>
    </div>
  );
}
