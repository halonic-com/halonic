# Decision: a Card's header puts its actions under the name when both don't fit on one row

- Task: HAL-22250
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22250 (the designer's spec for the kit `Card`, from the design check of cloud#301 on HAL-22249, after board 6's phone frames on HAL-13521; Nora reviews the pull request and Liam signs this note)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:gWD78cyNrxD/mYkAKmcN8cd9dZ82wiX12OoxKYyAmHjTVKQ3deJDdgGMZVREc+t9QnhtcKqqgp6KxXtFR+USCQ==

## What changes

- `kit.card`: the header was "that name and the card's `actions` on the right". It now reads "on
  the right, or under the name when both don't fit on one row (`kit.card-head-wrap`)". The rest of
  the requirement and its examples are unchanged.
- New, as a draft: `kit.card-head-wrap`, which says when the actions move under the name, where
  they start and how far below, and that a header with no name keeps its actions on the right.

This applies to every Card that has a name and `actions`, with no prop to turn it on. A header
whose name and actions fit on one row is drawn as before. Studio's one such card, a routine's When,
fits at every width, so no Studio screen changes. Halonic Cloud's Settings cards "Payment account"
and "When a customer leaves" change at phone widths once Cloud takes this kit.

No test was weakened, skipped or deleted. `card.test.tsx` gains four tests under
`kit.card-head-wrap`, and `e2e/card-head.spec.ts` measures the header in Chromium and WebKit.

## Why

At 390px a short note in `actions` squeezed the title onto two lines ("Payment / account" beside
"Only owners can change this"). Board 6's phone frames draw the title on its own row with the note
under it. The fix belongs in the kit `Card`, not in each page, so the active requirement's "on the
right" would be false for a card whose name and actions don't fit.

## Covers

- kit.card
