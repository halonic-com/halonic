# Decision: the Messenger's toasts sit above the message box

- Task: HAL-22601
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22601 (plan option B approved by the CTO on the task)
- Kind: user-visible

## What changes

In a window under 900 px, a toast such as "You can pin up to 3 chats." covered the message box's
Send. The kit's new `useToastClearOf(ref)` hook lets a page register a box that toasts must stay
clear of, and `ToastRegion` then sits 8 px above it. The Messenger registers its message box.

The requirement `messenger.touch-and-narrow` gains one example for this case and points to the new
requirement `kit.toast-clear-of-box`. Its sentence and other examples stay as they are. No test was
weakened or skipped.

## Why

Finding 6 of the 0.2.1 look check (HAL-22593): the toast hid Send in an 820 × 700 window.
`messenger.touch-and-narrow` is still `Since: unreleased`, added by halonic-com/halonic#7477, which
this pull request is stacked on.

## Covers

- messenger.touch-and-narrow
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:B3GLI16NKa/9ujlpqxQmCF7fA5QqVi0xQELj4DKqzmM7iJQvQaxqlFhR+3WjsTz3PII95dX2DJXau5abd9eaAA==
