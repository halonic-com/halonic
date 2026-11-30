# Decision: "Send without a screenshot" where no screenshot can be taken

- Approval: /HAL/issues/HAL-22275 (plan OK by Liam there, with four conditions; sketch on HAL-18562 §4)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:Sbe2aioO9h6kqpuKFMVGCkg+S+YCdIYtCT7B0l1F0YPuXW4RT5eWMYDufjP6hQ62gP04F8LO1b+snd0SXtHXCg==

The window that says screen capture isn't available and the macOS Screen
Recording explainer now offer "Send without a screenshot", a text button on
the left, as the sketch on HAL-18562 §4 has it. It shows the Send feedback
dialog without a crop in the Studio window where the shortcut was pressed, as
the dialog with a crop does (HAL-19528); the small windows get no dialog of
their own.

The shell remembers the label of the Studio window whose press was refused as
`unavailable` or `no_permission`. A new command,
`plugin:feedback|without_screenshot`, granted only to the two small windows'
capabilities, takes that label out (so it works once), closes the small
windows, focuses that window and sends it `feedback://without-screenshot`
with no payload, to it alone. It reads the caller from the calling webview,
never an argument, and refuses any other caller. No capability lets a page
emit events, and a new test checks that. `FeedbackCapture` gains
`sendWithoutScreenshot` and `onWithoutScreenshot`. The Studio window hears the
event only after its own press was refused, once.

Requirements changed:

- `feedback.unavailable` and `feedback.permission` add the button and what it
  does; `feedback.in-app` adds the dialog without a crop after a refused
  press.
- `studio.src-tauri.feedback-permission`: the explainer's capability now also
  grants `plugin:feedback|without_screenshot`.
- New: `studio.src-tauri.feedback-without-screenshot`.

Tests changed, none weakened: the capability tests in
`feedback_capture_tests.rs` and `feedback_permission_tests.rs` now expect the
new permission in the two small windows' lists, and
`start-studio.feedback.test.ts` expects the not-available window's text with
the new button.

## Covers

- feedback.unavailable
- feedback.permission
- feedback.in-app
- studio.src-tauri.feedback-permission
