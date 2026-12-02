# Decision: the rail entry window step opens Inbox's menu with a right-click, and the click test finds the folder picker by its box's id

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22695 (A0 delta for 0.2.2 on HAL-22685, Low 2); Liam signs this note in review
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:8d2wHpYYiQlgFp62l7hEaBBNHCqO5CBhzQDVqwF4icmlugPJEV53ik8nmHni5wsmv3HGBXO8xbaGYwaFojwADg==

## What changes

`studio-click-test.rail-entry-window-step` right-clicks Inbox on the icon rail to open its menu,
instead of clicking Inbox and then pressing Shift F10. `NO_MENU` now says the right-click showed no
"Open in new window", and `NO_WINDOW` names the open windows' labels and the errors Studio's page
logged, where the page puts a refused `open_app_window`. Before it counts the windows, the step
closes an Inbox window an earlier step left open, and it closes Inbox's window through its frame,
`Halonic Inbox.exe`, as its close button does, not with WebDriver's close. The step now makes
Studio's window wide (1280 × 800, `studio-click-test.wide-window`) as the other rail steps do, and
gives it its size back after, so a failed step's note starts with the size it ran in. Nothing else
in the step changes.

`studio-click-test.code-folder-open-step` finds the shell's folder picker as a dialog window with a
Select Folder button, among the desktop's windows and among each one's children, since the picker
is owned by Studio's window. It takes the folder's box by its name `Folder:` or by the common
dialog's id for it (1152 or 1148), or else the dialog's own Win32 Edit window under one of those
ids, whose text it sets with WM_SETTEXT.

`studio-click-test.pointer-clicks` adds the right click (button 2, which the page hears as
`contextmenu`) that the rail entry window step uses. `studio-click-test.results` adds that a
WebDriver call with no answer within 120 seconds fails naming its method and path, so the step's
`STEP_ERROR` says which call hung. `studio-click-test.paperclip-steps` item 13 now says the click
test never closes the app's windows with WebDriver's close, since the rail entry window step closes
Inbox's frame.

## Why

The click opens the entry's page, which then takes the focus for its heading. Shift F10 went to the
heading, not to the rail entry, so the step failed as `NO_MENU` on every installed-app run since it
landed. The app is right: `shell.rail-entry-window` opens the menu on a right-click, Shift F10 or
the Menu key on the entry, and the shell's unit tests cover the keys. A right-click is how a person
opens the menu, and the click test still checks that the menu opens one Inbox window, once.

With the right-click, the run on Runs reached the menu but no window followed, and the note said
nothing more; the step now runs on Inbox (HAL-22694), and a `NO_WINDOW` says why.

On the runner, step 83 found no picker: UI Automation lists an owned dialog under its owner, not
under the desktop, and the picker showed no edit box named `Folder:`, only the search box. The
common dialog's ids for the folder box are the same on every Windows, so the step finds the box
by them.

Without a limit, a WebDriver call the driver never answered waited for Node's own 5 minutes and
failed as a bare "fetch failed", which named no call.

In the 800 px window an earlier step leaves, the rail is the narrow one with names under the
icons, and the right-click landed on Code, not Inbox (studio-preview run 46789585220). The other
rail steps run in a wide window, so this one does too.

On Inbox, the Start menu shortcut steps before it leave Inbox's own window open (studio-preview
run 46752383805). The menu then only brings that window forward, and the count of one window more
can't hold, so the step starts from no Inbox window, as its requirement's example assumes.

WebDriver's close ended only Inbox's page: the shell kept the window in its frame, so the menu
brought forward a window WebDriver no longer listed, and the step failed as `NO_WINDOW` with the
shell's log still showing Inbox's window at work (studio-preview run 46762899275). Closing the
frame passes the close on to the window inside it, so the shell forgets it, as when a person
closes it.

## What does not change

`shell.rail-entry-window` and the app. Both steps' places, waits and failure codes. The rail entry
window step's tests keep their `expect` calls and add ones for the `NO_WINDOW` note and for an Inbox
window left open, for the window's size, and for a call with no answer; the `NO_WINDOW` and
`SECOND_WINDOW` notes they expect now start with "It ran in a 1280 × 800 window.", as every step in
a wide window's do. The code folder step's tests keep theirs.

## Covers

- studio-click-test.code-folder-open-step
- studio-click-test.paperclip-steps
- studio-click-test.pointer-clicks
- studio-click-test.rail-entry-window-step
- studio-click-test.results
