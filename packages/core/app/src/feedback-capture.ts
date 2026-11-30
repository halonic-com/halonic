import { serviceKey } from "./service-registry.ts";

/** The size of a still the shell took of a window, in device pixels. */
export interface FeedbackStillSize {
  readonly width: number;
  readonly height: number;
}

/** A still as the feedback draws it: its size in device pixels and its RGBA rows. */
export interface FeedbackStill extends FeedbackStillSize {
  readonly rgba: Uint8ClampedArray;
}

/** A box of the still, in its device pixels. */
export interface FeedbackArea {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The screen capture behind Send feedback, as the shell the Studio runs in gives it. Only the
 * window that pressed the shortcut may use the still it took. A call the shell refuses rejects
 * with the shell's refusal code as is: `unavailable` once it showed the window that says capture
 * isn't available, `no_permission` once it showed the explainer because macOS doesn't let Studio
 * read the screen (it asks nothing itself), `busy` while a still is being taken, `other_window`
 * when another window's press took the still, and `gone` once the still was dropped.
 *
 * On Windows and Linux no permission is needed: `requestScreenAccess` resolves `granted` and
 * `openScreenSettings` does nothing.
 */
export interface FeedbackCapture {
  /**
   * Takes a still of the calling window's own area, only while it is focused. Answers its size,
   * or `undefined` when the shell gave none it could use.
   */
  start(): Promise<FeedbackStillSize | undefined>;
  /** The whole still the calling window's press took, for the box on its overlay. */
  still(): Promise<FeedbackStill>;
  /** Keeps the crop of `area` of the still the calling window's press took. */
  select(area: FeedbackArea): Promise<void>;
  /** The crop the last `select` kept, for the Send feedback dialog. */
  crop(): Promise<FeedbackStill>;
  /** Ends the feedback: closes every feedback window and keeps nothing. */
  end(): Promise<void>;
  /**
   * The explainer's Continue: asks macOS to let Studio read the screen, which may show the
   * system's prompt. Only the explainer's window may ask, and only while it has focus. `granted`
   * means a still can be taken now, not that the person said yes: macOS usually applies a new
   * permission only once Studio restarts, so right after the prompt this is `not_granted`.
   */
  requestScreenAccess(): Promise<ScreenAccess>;
  /** Opens System Settings at Privacy & Security → Screen & System Audio Recording. */
  openScreenSettings(): Promise<void>;
  /**
   * "Send without a screenshot", for the window that says capture isn't available and the
   * explainer only; the shell refuses any other window as `not_a_feedback_window`. It closes both
   * and tells the Studio window whose press was refused to show the Send feedback dialog without a
   * crop, once: after that, or once that window closed, it rejects with `gone`. The calling window
   * hears nothing back.
   */
  sendWithoutScreenshot(): Promise<void>;
  /**
   * Calls `listener` when the window that says capture isn't available, or the explainer, chose
   * "Send without a screenshot" after this window's press was refused; for Studio's own windows,
   * which hear only what is sent to them. It carries nothing. Gives the function that stops it,
   * which the caller runs when that feedback ends.
   */
  onWithoutScreenshot(listener: () => void): () => void;
}

/** Whether Studio can read the screen now: `granted` only once a still can be taken. */
export type ScreenAccess = "granted" | "not_granted";

/** The key the Studio provides a {@link FeedbackCapture} under. */
export const feedbackCaptureKey = serviceKey<FeedbackCapture>("feedback.capture");
