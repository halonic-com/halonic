# @halonicjs/studio-feature-feedback

Screenshot feedback: press the shortcut in a Studio window (Ctrl+Shift+F, ⌘ ⇧ F on macOS),
select an area of that window, write a line, and Studio sends it to Paperclip as a task.

- **Layer:** studio
- **Owner:** tomas
- **Public API:** `@halonicjs/studio-feature-feedback` (the feature) and `@halonicjs/studio-feature-feedback/api`

This package holds the feedback windows' pages and the parts with no screen or native code:

- `crop.ts`: the selection box on one screen, the 8 × 8 minimum, the crop in device pixels and
  the size label (`feedback.crop`).
- `payload.ts`: the task made from the text and the moment: title, description, screenshot
  file (`feedback.payload`).
- `outbox.ts`: feedback kept while Studio is offline or not connected, sent later
  (`feedback.outbox`). Every try of one feedback goes with the same ID, which Paperclip keeps as
  the task's idempotency key, so a lost reply never makes a second task; each screenshot waits in
  its own file, never in the waiting list (`feedback.outbox-retry`). A new feedback doesn't wait
  for older waiting ones, so the words never promise an order.

The screen capture is the `FeedbackCapture` service from `@halonicjs/app`; the feature never calls
the shell itself. In the desktop app it is `tauriFeedbackCapture` from `@halonicjs/studio-services`,
which calls the shell's `plugin:feedback|…` commands.

The sender is `PaperclipFeedback` from `@halonicjs/adapter-paperclip-client`; Studio's services
hand it in, with the key behind its guard.

- `in-app/`: the shortcut, heard only by the focused Studio, Inbox or Messenger window; a press
  asks the capture for a still of that window (`start`) and shows the overlay in it
  (`feedback.in-app`). `overlay/` is that see-through selection overlay over the live app: a
  light dim, the hint, the box and its size; letting go of a box calls the capture's `select`
  and Esc its `end` (`feedback.overlay`). Once the shell kept the crop, `send/` is the
  Send feedback dialog in that same window (`feedback.send-window`): under the crop, the app and
  window from the window's title at the press, and "Select again", which closes the dialog,
  keeps the text and starts a new selection (`feedback.select-again`). The dialog says whether
  Studio is offline or not connected to Paperclip from the window's `connection`, and follows it
  while it shows (`feedback.send-states`).
- `feedback-windows.tsx`: the pages Studio mounts in the shell's feedback windows, with no
  workspace. `unavailable/` is
  the window a press opens where no still can be taken, Wayland and macOS before 14
  (`feedback.unavailable`), and the macOS Screen Recording explainer a press opens while Studio may
  not capture the screen (`feedback.permission`). Only its Continue asks macOS, so a key press never
  brings up the system's prompt; `granted` means a still can be taken now, and macOS usually needs
  Studio to restart first. The shell's `feedback.screenCaptureAsked` is only a hint that Continue
  was used: a press always reads the permission itself.

- `settings/`: Settings → Keyboard, the **Send feedback** row whose **Change** records a new
  shortcut and hands it to the shell's `plugin:feedback|shortcut_set` (`feedback.settings-shortcut`),
  under it the **Quick ask** row, for quick ask's keys through `AskKeysSettingsService` from
  quick ask's `api.ts`, with the taken and Wayland lines (`feedback.settings-quick-ask`),
  and Settings → Feedback, the **Project** and **Assign to** the Send feedback dialog reads
  (`feedbackPrefs`, host settings) and how many feedbacks wait (`feedback.settings-section`). Both
  show only in Studio's own main window, where the app gives `FeedbackSettingsService`.

- `send/`: the Send feedback dialog, its crop, text and footnote (`feedback.send-window`), and
  its fallback states (`feedback.send-states`): the crop's skeleton and the crop that couldn't be
  loaded, with **Send without a screenshot**; the offline Callout before Send (the dialog's
  `connection`); and a refused Send, which keeps the dialog open with **Try again**. The sender
  answers `taken` or `refused` with Paperclip's reason. The crop that couldn't be loaded offers
  **Select again** only where the page gets `selectAgain`. The crop box gives way in a short window
  (`send/crop-view.tsx`: 220 px in a window 720 px or taller, down to 96 px), so the notice and
  footnote stay above the footer; a Playwright e2e (`e2e/short-window.spec.ts`, its own CI step)
  checks it.
- `help/`: **Help › Quick ask ({keys})** and its Ctrl K entry, which show quick ask's box through
  the app's `AskOpenerService` (`feedback.help-quick-ask`), and `AskKeysTextService`, quick ask's
  keys as a sentence names them, which the first-run card reads too. Keys that don't work aren't
  named. **Help › Send feedback ({keys})** and its Ctrl K entry begin a feedback through the
  host's `start`, which the main window takes from `startInAppFeedback`. They show only while
  Studio is connected to Paperclip, by the host's same `connected` check
  (`feedback.help-send-feedback`).

The still and the shortcut's saved value are the shell's (`apps/studio/src-tauri/src/feedback_*.rs`).
Sending from the Send feedback dialog, through the outbox and the agent host, comes in a later
pull request (HAL-19528).

## Example

```ts
import { buildFeedbackTask, FeedbackOutbox } from "@halonicjs/studio-feature-feedback";

const build = buildFeedbackTask({
  text: "Run list jumps",
  app: "Halonic Studio",
  window: "Runs",
  capturedAt: new Date(),
  utcOffsetMinutes: -new Date().getTimezoneOffset(),
  studioVersion: "0.2.0",
  screenshot: { width: 1280, height: 660 },
  project: "Halonic apps",
  assignee: "Chief",
});
if (build.kind === "task") {
  const outcome = await outbox.submit(build.task, png);
  // "sent" → Feedback sent toast; "saved" → Feedback saved toast
}
```
