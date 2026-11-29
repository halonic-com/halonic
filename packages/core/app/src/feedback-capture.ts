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
 * isn't available, `busy` while a still is being taken, `other_window` when another window's
 * press took the still, and `gone` once the still was dropped.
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
}

/** The key the Studio provides a {@link FeedbackCapture} under. */
export const feedbackCaptureKey = serviceKey<FeedbackCapture>("feedback.capture");
