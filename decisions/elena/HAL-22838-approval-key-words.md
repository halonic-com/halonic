# Decision: the approval-key card names Halonic and keeps the OS's reason in Copy details

- Approval: team wording decision on an approved screen from the 1–2 Dec words check (HAL-22835, HAL-22838), no board card; Liam approves this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:3KKaYcMw9ZJBMOhuE64NkWhHMHFWH5F7BI8aCR9IkBRoH4uSbF9RyjLRmRA+owz7hUzoijhsAHgtAWcgH/mbCQ==

## What changes

`inbox.answer-refused` says "Halonic" where it said "Studio" for what the app can't do, and its
restart step is "quit Halonic and open it again" (or "open Halonic again") in place of "close
Studio and open it again". The card's sentences change the same way, and the tests that quote them
quote the new ones.

When the file manager can't show the key folder, the card says "Couldn't show the folder: your
file manager didn't open it." with **Copy details**, which holds the file manager's own reason. The
requirement gains an example for it. The two tests that checked the OS's text on the card (and its
one full stop) are replaced by one that checks the plain line, that the OS's text isn't on the card
and that Copy details copies it. No other example or test is removed or weakened.

## Why

Microcopy 1.6 E6 says "Halonic" for what Halonic does or can't do, with "Studio" only next to the
terminal, and 4.1 and 13.1 settle the restart step as "Quit Halonic and open it again", as the
Local only refusal already says. Microcopy 1.4 and 1.6 E3 say an OS message is never the reason on
its own: it goes to Copy details.

## Covers

- inbox.answer-refused
- packages/studio/features/inbox/src/ui/agent-item-refusals.test.tsx
