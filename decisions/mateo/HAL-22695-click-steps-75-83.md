# Decision: the rail entry window step opens Runs' menu with a right-click

- Approval: HAL-22695 (A0 delta for 0.2.2 on HAL-22685, Low 2); Liam signs this note in review
- Kind: internal

## What changes

`studio-click-test.rail-entry-window-step` right-clicks Runs on the icon rail to open its menu,
instead of clicking Runs and then pressing Shift F10. `NO_MENU` now says the right-click showed no
"Open in new window". Nothing else in the step changes.

## Why

The click opens Runs, whose page then takes the focus for its heading. Shift F10 went to the
heading, not to the rail entry, so the step failed as `NO_MENU` on every installed-app run since it
landed. The app is right: `shell.rail-entry-window` opens the menu on a right-click, Shift F10 or
the Menu key on the entry, and the shell's unit tests cover the keys. A right-click is how a person
opens the menu, and the click test still checks that the menu opens one Runs window, once.

## What does not change

`shell.rail-entry-window` and the app. The step's place, waits and other failure codes. Its tests
keep their count and their `expect` calls.

## Covers

- studio-click-test.rail-entry-window-step
