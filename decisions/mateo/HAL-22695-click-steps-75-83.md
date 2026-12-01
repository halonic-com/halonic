# Decision: the rail entry window step opens Inbox's menu with a right-click

- Approval: HAL-22695 (A0 delta for 0.2.2 on HAL-22685, Low 2); Liam signs this note in review
- Kind: internal

## What changes

`studio-click-test.rail-entry-window-step` right-clicks Inbox on the icon rail to open its menu,
instead of clicking Inbox and then pressing Shift F10. `NO_MENU` now says the right-click showed no
"Open in new window", and `NO_WINDOW` names the open windows' labels and the errors Studio's page
logged, where the page puts a refused `open_app_window`. Before it counts the windows, the step
closes an Inbox window an earlier step left open, and it closes Inbox's window through its frame,
`Halonic Inbox.exe`, as its close button does, not with WebDriver's close. Nothing else in the step
changes.

## Why

The click opens the entry's page, which then takes the focus for its heading. Shift F10 went to the
heading, not to the rail entry, so the step failed as `NO_MENU` on every installed-app run since it
landed. The app is right: `shell.rail-entry-window` opens the menu on a right-click, Shift F10 or
the Menu key on the entry, and the shell's unit tests cover the keys. A right-click is how a person
opens the menu, and the click test still checks that the menu opens one Inbox window, once.

With the right-click, the run on Runs reached the menu but no window followed, and the note said
nothing more; the step now runs on Inbox (HAL-22694), and a `NO_WINDOW` says why.

On Inbox, the Start menu shortcut steps before it leave Inbox's own window open (studio-preview
run 46752383805). The menu then only brings that window forward, and the count of one window more
can't hold, so the step starts from no Inbox window, as its requirement's example assumes.

WebDriver's close ended only Inbox's page: the shell kept the window in its frame, so the menu
brought forward a window WebDriver no longer listed, and the step failed as `NO_WINDOW` with the
shell's log still showing Inbox's window at work (studio-preview run 46762899275). Closing the
frame passes the close on to the window inside it, so the shell forgets it, as when a person
closes it.

## What does not change

`shell.rail-entry-window` and the app. The step's place, waits and other failure codes. Its tests
keep their `expect` calls and add one for the `NO_WINDOW` note and one for an Inbox window left open.

## Covers

- studio-click-test.rail-entry-window-step
