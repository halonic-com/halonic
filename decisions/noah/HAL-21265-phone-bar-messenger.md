# Decision: the phone's bottom navigation gets Messenger as its second item, shown once Messenger has a page

- Task: HAL-21265
- Approval: plan approved by the maintainer on HAL-21385; the flow is line 43 of the rail flows on HAL-20673, on its recommended option
- Kind: user-visible

## What changes

`shell.phone-bars`: the bottom navigation's items are Home, Messenger, Inbox, Runs and More, in that order, each with its name as text under its icon. Messenger shows while its rail entry shows for the open folder and opens Messenger's page, with the entry's own name and icon. Three examples are added; none is removed.

`shell.place-stacks`: the phone keeps five stacks instead of four. Messenger's page opens at the top of Messenger from any place, and Back at its top goes to Home, as for Inbox and Runs. One example is added.

Nothing changes on screen today: Messenger's rail entry opens no page until Messenger is rebuilt inside the Studio window, so its tab stays out of the bar until then, and no tab ever opens an empty place. No test was weakened, skipped or deleted.

## Why

The rail flows put Messenger in the phone's bar, next to Home, so a person reaches their agents' conversations in one tap, as on the desktop rail. Building the place now, behind the entry's own page, means the tab appears by itself when Messenger's page lands, with no second change to the shell.

## Covers

- shell.phone-bars
- shell.place-stacks
