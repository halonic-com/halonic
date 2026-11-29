# Decision: the Send feedback shortcut row no longer says another app took the keys

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-19895 (Julian's review of the Send feedback docs page, item 3; the shortcut is heard in Studio's own windows only since HAL-19270)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:zIW3IJQTDODx0+KI9OQHNdpEkkxrEj85UWE0k9ULusA/Zy4GYkbhjm2PbApjLukUaitsEhKb0KnuMPqZUeUdAg==

## What changes

`feedback.settings-shortcut` said that when the shell answers `taken`, the Send feedback row keeps
the old keys and says "{Shortcut} is taken by another app. Choose another." in the attention
colour. That sentence goes: the row now says "Couldn't save "Send feedback" on this computer."
whenever the shell doesn't save the keys. The example for `taken` becomes one for a save the shell
refuses, and the examples of this requirement and of `feedback.unavailable` use the default
Ctrl+Shift+F instead of the old Ctrl+Alt+F. The Keyboard section's `taken` branch goes with its
test "keeps the old keys and says so when another app holds the new ones", so
`feedback.settings-shortcut` runs one test fewer. `feedback.settings-quick-ask` no longer says its
`taken` line uses the same words as the Send feedback row, since that row has no such line now.

## Why

Since HAL-19270 the shortcut is heard inside Studio's own windows only and nothing is registered
system-wide, so no other app can hold it: `shortcut_set` in `feedback_shortcut.rs` refuses only
as `invalid` or `failed`. The `taken` sentence promised an answer the shell never gives, and the
docs page (HAL-19209) can't describe it. Quick ask's row keeps its own `taken` line, since its keys
are registered system-wide.

## Covers

- feedback.settings-shortcut
- feedback.settings-quick-ask
- feedback.unavailable
- packages/studio/features/feedback/src/settings/keyboard-section.test.tsx
