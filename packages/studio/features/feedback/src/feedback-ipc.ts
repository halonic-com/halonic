/**
 * The shell's commands for the feedback (`feedback_capture.rs`). Each window's capability grants
 * only its own: Studio's own windows (Studio, Halonic Inbox, Halonic Messenger) `start`, `still`,
 * `select` and `end`, the Send feedback window `crop` and `end`, the not-available window `end`.
 */
export const feedbackCommands = {
  /**
   * Takes a still of the calling window's own area, only while it is focused; answers its
   * `{ width, height }` in device pixels.
   */
  start: "plugin:feedback|start",
  /**
   * The whole still the calling window's press took, in the still's format, for the box on its
   * overlay; refused as `other_window` or `gone` like `select`.
   */
  still: "plugin:feedback|still",
  /**
   * Keeps the crop of a box of the still the calling window's press took, in its device pixels;
   * refused as `other_window` when another window's press took it.
   */
  select: "plugin:feedback|select",
  /** The Send feedback window's crop, in the still's format; refused as `gone` once dropped. */
  crop: "plugin:feedback|crop",
  /** Ends the feedback: closes every feedback window and keeps nothing. */
  end: "plugin:feedback|end",
} as const;

/** The shell's IPC as the feedback windows use it; Studio's `TauriIpc` is one. */
export interface FeedbackIpc {
  /** Calls a shell command with its arguments; rejects with whatever the shell refuses with. */
  invoke(command: string, args?: Record<string, unknown>): Promise<unknown>;
}

/** Ends the feedback; a shell that can't says why in the console, since the page has nowhere else. */
export function endFeedback(ipc: FeedbackIpc): void {
  ipc.invoke(feedbackCommands.end).catch((error: unknown) => {
    console.error("The feedback didn't end:", error);
  });
}
