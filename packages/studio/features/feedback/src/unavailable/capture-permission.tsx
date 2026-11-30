import type { FeedbackCapture } from "@halonicjs/app";
import { Button } from "@halonicjs/studio-kit";
import { useState } from "react";
import { endFeedback, sendWithoutScreenshot } from "../end-feedback.ts";
import { feedbackWords } from "../feedback-words.ts";
import { useEscapeEnds } from "../use-escape-ends.ts";

/** Props for {@link CapturePermission}. */
export interface CapturePermissionProps {
  /** The capture, to ask macOS, open System Settings and close the window. */
  readonly capture: FeedbackCapture;
  /**
   * Whether Continue was used before, as the shell's hint `feedback.screenCaptureAsked` says:
   * macOS shows its prompt only once, so then the window offers System Settings instead.
   */
  readonly asked: boolean;
  /** The person's current shortcut as a sentence writes it, such as "⌘⌥F". */
  readonly shortcut: string;
}

/**
 * The explainer a press opens on macOS while Studio may not capture the screen
 * (`feedback.permission`, sketch on HAL-18562 §4). Only its Continue asks macOS, so a key press
 * never brings up the system's prompt. After Continue, or once it was used, it offers "Open System
 * Settings" and says that macOS applies the permission only after Studio restarts. "Not now" or Esc
 * closes it. "Send without a screenshot", on the left, closes it and shows the Send feedback dialog
 * without a crop in the Studio window where the shortcut was pressed.
 */
export function CapturePermission({ capture, asked, shortcut }: CapturePermissionProps) {
  useEscapeEnds(capture);
  const [askedNow, setAskedNow] = useState(asked);
  const onContinue = async () => {
    try {
      const access = await capture.requestScreenAccess();
      if (access === "granted") return endFeedback(capture);
    } catch (refusal) {
      console.error("macOS wasn't asked for Screen Recording:", refusal);
    }
    setAskedNow(true);
  };
  const onOpenSettings = () => {
    capture.openScreenSettings().catch((error: unknown) => {
      console.error("System Settings didn't open:", error);
    });
  };
  return (
    <div className="fixed inset-0 flex flex-col justify-between gap-4 bg-app-panel p-6 text-fg">
      <div className="flex flex-col gap-3 text-body">
        <h1 className="text-title font-semibold">{feedbackWords.permissionTitle}</h1>
        <p>{feedbackWords.permissionWhy}</p>
        <p>{feedbackWords.permissionHow(shortcut)}</p>
        <ol className="list-decimal pl-5">
          {feedbackWords.permissionSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {/* Rendered empty from the start, so a screen reader announces the line when Continue
            fills it in: focus stays on the button that turns into Open System Settings. */}
        <p aria-live="polite" className="text-fg-muted">
          {askedNow ? feedbackWords.permissionRestart : null}
        </p>
      </div>
      <div className="flex justify-between gap-2">
        <Button variant="ghost" onClick={() => sendWithoutScreenshot(capture)}>
          {feedbackWords.sendWithoutScreenshot}
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => endFeedback(capture)}>
            {feedbackWords.notNow}
          </Button>
          {askedNow ? (
            <Button variant="primary" onClick={onOpenSettings}>
              {feedbackWords.openSettings}
            </Button>
          ) : (
            <Button variant="primary" onClick={() => void onContinue()}>
              {feedbackWords.continue}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
