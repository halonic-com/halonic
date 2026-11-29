# Decision: the feedback settings no longer answer `taken`

- Approval: dropping `taken` OK'd on HAL-19895 (Liam); Liam signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:vV0ifoCBC5ed8H06CwzpMmAcXUtBrgMNjBXwn40j0g9qwCaQzcFml+5c01fgaqU1ZI1ZlvxVobIT5kMhxcFUAQ==

## What changes

`studio.feedback-settings` drops `taken` from the shell refusals the feedback settings answer with:
they answer `invalid`, `unavailable` or `failed`, and throw any other failure. Its second example
changes from `taken` to `failed`, as the test that verifies it now does. `ShortcutChange` in the
feedback feature's `api.ts` drops `taken` with it.

## The rule

The feedback settings answer only with the refusals the shell's `plugin:feedback|shortcut_set` can give.

## Why

The shell's `shortcut_set` (`feedback_shortcut.rs`) refuses only as `invalid` or `failed`, so
`taken` was never answered, and `feedback.settings-shortcut` no longer has a "taken" line. The
requirement is `Since: unreleased`, so no release promised it. The test keeps the same expects: a
named refusal and an unnamed failure.

## Covers

- studio.feedback-settings
