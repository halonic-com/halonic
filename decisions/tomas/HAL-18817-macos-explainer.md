# Decision: on macOS without Screen Recording, the feedback shortcut opens Studio's explainer, and only its Continue asks macOS

- Task: HAL-18817
- Approval: Liam approved the plan on HAL-22271 (https://paperclip.halonic.com/HAL/issues/HAL-22271), with five conditions this pull request carries out. Liam reviews the security and the `core/app` change and signs this note in review.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:A+9idbT3nHZC0RMZLg2U0YKm3YcVKC/mB47xVzo4CU9ajyFlOMHM89E0tfJKWOXxpvLBsQcYOmSAcXERGAGVDw==

## What changes

Until now a press on macOS without Screen Recording opened the "can't take a screenshot on this system" window (PR 1, #7325). Now it opens Studio's own explainer, with the words of the sketch on HAL-18562 §4.

- **No first-use prompt from a key press.** A press still only reads the permission (`CGPreflightScreenCaptureAccess`) and asks nothing. Without it, `start` is refused as the new `no_permission` and the shell opens the `feedback-permission` window. Only that window's Continue calls `permission_request`, which may bring up macOS' prompt. macOS 15's periodic reminder is Apple's and isn't covered by this.
- **Only the explainer reaches the two new commands.** Its capability grants `permission_request`, `permission_settings` and `end`, and nothing else; no other capability grants the first two, and a test reads every capability file to check that. Each command also checks the window's label, and `permission_request` refuses as `not_focused` unless the explainer has focus.
- **`granted` means usable now.** macOS usually applies a new permission only after the app restarts, so right after the prompt the answer is `not_granted`. The explainer then says Studio must restart and offers "Open System Settings". The docs describe `granted` as "a still can be taken now", not "the person said yes".
- **`feedback.screenCaptureAsked` is a hint only.** `permission_request` saves it, and the explainer shows "Open System Settings" instead of Continue once it is set. Nothing skips the permission check because of it: a person may turn Studio on in System Settings without ever choosing Continue.
- **The explainer gets no host settings command.** The shell hands its page the hint and the saved shortcut as JSON in an initialization script. A test checks that a shortcut holding quotes and script is read back as text.
- **`FeedbackCapture` (core/app) gains `requestScreenAccess()` and `openScreenSettings()`**, and its doc lists the `no_permission` refusal. On Windows and Linux the first resolves `granted` and the second does nothing. `tauriFeedbackCapture` and the e2e page's fake implement both.
- **A window across two displays is cut at the edge of the display that holds its top-left corner** (Liam's note on PR 1). ScreenCaptureKit reads one display. The still keeps the window's size and the part on the other display stays black, so the page's mapping from CSS pixels to the still's doesn't change.
- **Left out:** "Send without a screenshot" in the explainer. The not-available window doesn't have it either (HAL-18563 PR C2). Both get it in the follow-up task named in the pull request.

## Requirements

- `studio.src-tauri.feedback-presses`: macOS without Screen Recording now opens the explainer and is refused as `no_permission`, no longer `unavailable`.
- `feedback.unavailable`: macOS before 14 replaces "macOS" in its example of where no still can be taken.
- `feedback.in-app`: `no_permission` joins the refusals for which the page shows nothing.
- `studio.feedback-windows`: the `feedback-permission` window shows only the explainer.
- `studio.src-tauri.crates.screen-still.screen-still`: a window across two displays is cut at the edge of the display that holds its corner.
- New: `studio.src-tauri.feedback-permission` and `feedback.permission`.

## Covers

- studio.src-tauri.feedback-presses
- feedback.unavailable
- feedback.in-app
- studio.feedback-windows
- studio.src-tauri.crates.screen-still.screen-still
