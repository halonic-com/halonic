# Decision: a phone tab is as wide as its name before the free room is shared, and the kit's layout is measured in a browser in CI

- Task: HAL-21386
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21386 (found while measuring for HAL-21265, which adds Messenger to Studio's phone bar; a team decision for a detail of an approved screen; the reviewer of the pull request signs this note)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:E938hHE+TBRmgXcyKPt005J4064ML/Z5LHgygiXVK1uapVq3dh8z4T3XPyvndLiRsYpWZ+uwbx8BtnjAcLB1CA==

## What changes

`kit.phone-tab-bar` said the tabs share the width equally. Five equal tabs get 64px each in a 320px window, and "Messenger" needs 69px, so it was cut to "Messen…". Now a tab starts from the width of its 56px pill, or of its name when that is longer, and the tabs share the room that is left equally. Five names show whole at 320px (they need 56 + 69 + 56 + 56 + 56 = 293px). Bars whose names all fit the pill, such as today's Home, Inbox, Runs and More, and the phone Inbox's two tabs, are laid out exactly as before: equal tabs. In a bar narrower than its tabs need, the tabs give way together, the longest name is cut first, its name for a screen reader stays whole, and nothing scrolls sideways at 195px (HAL-13895).

The requirement also says how big the running dot is: 6px, centred on the icon's corner, with the rest of the icon showing. That was always meant; the dot was drawn 20px wide, over the icon, because the icon's wrapper sized every child. The requirement gains four examples for the two rules. No test was weakened or skipped; the unit test gains checks.

Under `.github/`, CI's `e2e` job gets one more step, the kit's own end-to-end run, and one more folder in its failure report. It only adds a check.

## Why

A unit test in jsdom reads class names, and the dot's `size-1.5` was there all along, so only a browser could show the bug. The kit had no browser test, so it gets one, run where the shell's and the features' already run. The cut name is the difference between a bar a user can read and one they can't, at the narrowest phone width we support.

## Covers

- kit.phone-tab-bar
- .github/
