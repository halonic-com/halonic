# Decision: the phone's bottom navigation gets Messenger as its second item, shown once Messenger has a page

- Task: HAL-21265
- Approval: plan approved by the maintainer on HAL-21385, and the tab's gate on HAL-21388; the flow is line 43 of the rail flows on HAL-20673, on its recommended option
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:u4cykQi0sGfmeyKoC5NBuEc6fqRv0ovTMITcmR9wKdYTy451Qy2NpaHJjHP85hUdPNqPC3Src8cujb4v2dgPAA==

## What changes

`shell.phone-bars`: the bottom navigation's items are Home, Messenger, Inbox, Runs and More, in that order, each with its name as text under its icon. Messenger shows while its rail entry shows for the open folder and opens Messenger's page, with the entry's own name and icon. Three examples are added; none is removed.

`shell.place-stacks`: the phone keeps five stacks instead of four. Messenger's page opens at the top of Messenger from any place, and Back at its top goes to Home, as for Inbox and Runs. One example is added.

`shell.phone-back` and `shell.studio-phone`: both name Messenger where they list the phone's places. Back at the top of Messenger goes to Home, and the Studio window's bottom navigation shows Messenger after Home while its rail entry shows for the open folder and opens Messenger's page. One example is added to `shell.studio-phone`.

`messenger.rail-entry`: the entry opens no page, or Messenger's page on the phone (`phonePlaceTops.messenger`), the only page the bar shows the tab for. One example is added, with a test that fails when the entry opens any other page.

Nothing changes on screen today: Messenger's rail entry opens no page, so its tab stays out of the bar, and no tab ever opens an empty place. No test was weakened, skipped or deleted.

## Why

The rail flows put Messenger in the phone's bar, next to Home, so a person reaches their agents' conversations in one tap, as on the desktop rail. The phone's place, its stack and its tab are built now, behind the entry's own page, so they are tested before anyone can reach them. The tab doesn't turn on by itself: the Studio window draws nothing for the page `messenger` yet, so Messenger's page inside the Studio window is a further change to the shell (HAL-21389). That change gives the entry its page, and the check in `messenger.rail-entry` makes sure it is the page the bar reads.

## Covers

- shell.phone-bars
- shell.place-stacks
- shell.phone-back
- shell.studio-phone
- messenger.rail-entry
