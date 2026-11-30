/**
 * The words the feedback feature shows, as Sofia's sketch gives them
 * (HAL-18562, decided with the team under the board's go-ahead on HAL-10).
 */
export const feedbackWords = {
  /** The overlay's hint, before the Enter key. */
  dragHint: "Drag to select an area",
  /** The overlay's hint, after the Enter key (Sofia, HAL-19017). */
  enterHint: "for the whole window",
  /** The overlay's hint, after the Esc key. */
  escHint: "to cancel",
  /**
   * Where no still can be taken yet, such as macOS before 14 or Linux on Wayland. The one string no
   * sketch had; Sofia checks it on HAL-18970.
   */
  unavailable: "Studio can't take a screenshot for feedback on this system.",
  /** Closes the not-available window. */
  notNow: "Not now",
  /**
   * The Screen Recording explainer on macOS, from the sketch's §4 (HAL-18562). `keys` is the
   * person's current shortcut.
   */
  permissionTitle: "Allow screen capture for feedback",
  permissionWhy:
    "To send a screenshot with your feedback, macOS needs to let Halonic Studio capture the screen.",
  permissionHow: (keys: string) =>
    `Studio takes one picture when you press ${keys} and keeps only the area you select. It never records in the background.`,
  permissionSteps: [
    "Choose Continue, then Open System Settings.",
    "Turn on Halonic Studio under Screen & System Audio Recording.",
    "If macOS asks, choose Quit & Reopen.",
  ],
  /**
   * After Continue, or once it was used: macOS usually lets Studio capture the screen only after
   * Studio restarts (Liam on HAL-22271). Not in the sketch; Sofia's wording on HAL-22347.
   */
  permissionRestart:
    "macOS lets Studio capture the screen only after Studio restarts. If it doesn't restart by itself, quit Halonic Studio and open it again.",
  continue: "Continue",
  openSettings: "Open System Settings",
  /** Under the text field when Send is pressed with nothing written. */
  emptyText: "Write a line about what you saw.",
  /** The Send feedback dialog's title, and its two buttons. */
  sendTitle: "Send feedback",
  cancel: "Cancel",
  send: "Send",
  /** Send while the feedback is handed on. */
  sending: "Sending…",
  placeholder: "What did you notice? The first line becomes the title.",
  /** The text field's name for screen readers: the placeholder's question (design check, HAL-19208). */
  textLabel: "What did you notice?",
  /** Under the text field: where the task goes and what it carries. */
  footnote: (project: string, assignee: string) =>
    `Goes to ${project} as a task in Paperclip for ${assignee}, with the app, window, time and Studio version.`,
  /** After the Ctrl Enter (⌘ ↩) keys at the footnote's right. */
  sendKeyHint: "send",
  /** The toasts after Send, from the sketch's §3. */
  sentTitle: "Feedback sent",
  sentLine: (taskId: string, title: string) => `${taskId} · ${title}`,
  openTask: "Open task",
  savedTitle: "Feedback saved",
  savedUntilOnline: "It sends by itself once Studio is back online.",
  savedUntilConnected: "It sends by itself once Studio is connected to Paperclip.",
  discardedTitle: "Feedback discarded",
  undo: "Undo",
  /**
   * The Send feedback window's fallback states (Noah's design on HAL-19384, words approved with
   * Sofia's changes on HAL-19391). In the crop box when the crop couldn't be loaded:
   */
  cropFailed: "Couldn't load the screenshot.",
  /**
   * The crop's name for screen readers, with "{App} · {Window title}" it was taken of, or none
   * when the dialog is given no app or window (Sofia's acceptance row B7 on HAL-20245).
   */
  cropLabel: (where: string) => (where === "" ? "Selected area" : `Selected area of ${where}`),
  /** In that box, and at the right of the line under the crop: a new selection, keeping the text. */
  selectAgain: "Select again",
  sendWithoutScreenshot: "Send without a screenshot",
  /** Above the footnote before Send, when Send would save the feedback to send later. */
  offlineTitle: "Studio is offline",
  offlineText:
    "Send saves your feedback on this computer and sends it automatically once Studio is back online.",
  notConnectedTitle: "Studio isn't connected to Paperclip",
  notConnectedText:
    "Send saves your feedback on this computer and sends it automatically once Studio is connected to Paperclip.",
  /**
   * Above the footnote when Paperclip refused the feedback; `reason` has no full stop at its end.
   * A Send without a screenshot leaves only the text (Noah's check on HAL-22318).
   */
  refusedTitle: "Couldn't send your feedback",
  refusedText: (reason: string, withScreenshot: boolean) =>
    withScreenshot
      ? `Paperclip said: ${reason}. Your text and screenshot are still here.`
      : `Paperclip said: ${reason}. Your text is still here.`,
  tryAgain: "Try again",
  /** Above the footnote when the crop couldn't be made into a PNG. */
  noPngTitle: "Couldn't prepare the screenshot",
  noPngText: "Your text is still here.",
} as const;
