# Decision: the Send feedback crop box gives way in a short window

- Approval: /HAL/issues/HAL-21364 (design decided there by the feature's designer, after the look check of #7007 on HAL-21355)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:zBlWtT/RsDl5OT9E9nERvuLm++jqsavUZpd8OCQAfHLWrOf1E1kG3C4SE/0vqbEXJyQ0oTqzUBnmbk5RS4VPBw==

Since the Send feedback dialog shows the "Studio is offline" and "Studio isn't
connected to Paperclip" notice, it needs 654 px. In a window under 718 px tall
the dialog's body scrolled, and the part under the footer was the notice's
sentence and the footnote, with no scrollbar and nothing Tab could reach.

The crop box is now `clamp(96px, 100dvh - 500px, 220px)` high instead of a
fixed 220 px: 220 px in every window 720 px or taller, 100 px at 800 × 600,
and the same with or without the notice. The crop is fitted into the box as it
is, still never stretched. `feedback.send-window` now says the box is lower in
a window under 720 pixels tall but never under 96 pixels, with an 800 × 600
example; `feedback.send-states` drops "220-pixel" from "its crop box".

The existing `verifies(…)` tests stay as they were. A new Playwright test in
the CI `e2e` job (`packages/studio/features/feedback/e2e/`) checks the dialog
at 800 × 600, offline and not connected, and at 1440 × 900; `ci.yml` gets the
step that runs it.

## Covers

- feedback.send-window
- feedback.send-states
- .github/
