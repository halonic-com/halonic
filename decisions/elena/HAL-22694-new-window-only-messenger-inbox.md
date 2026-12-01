# Decision: "Open in new window" only for Messenger and Inbox in 0.2.2

- Approval: Liam's decision on HAL-22694 (the narrow fix for the 0.2.2 A0 delta, Low 1, on HAL-22685)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:RjDm7g+GExGrbGHotzfTpfDngUPsQGyqKLOt2VREQs12zUnivL/umbcdRpOY/nPWmIpczcEFbuxOAjyu9gh+Bg==
- Task: HAL-22694

## What changes

`shell.rail-entry-window` offers the rail entry menu and the palette's "Open … in new window" only
for Messenger and Inbox. Home, Code, Library, Runs and Changes get neither, and the requirement's
examples now use Inbox. The palette test that expected "Open Home in new window" now expects only
Inbox, and the rail menu tests open Inbox's menu instead of Runs' and Home's.

`studio-click-test.rail-entry-window-step` opens Inbox's own window instead of Runs', so its
requirement, examples and failure code (`NO_INBOX_IN_RAIL`) name Inbox.

## Why

The five entries' windows aren't granted `reopen_folder` and the other commands their page needs
(they are only in `desktop-show-main-window.json`, `desktop-open-in-main-window.json` and
`desktop-window-request.json`), so the window says "Open Halonic to choose a workspace." and
reopens at every start. Granting them is HAL-22634, which needs its own review; narrowing what
Studio offers is the safe fix for the release. The click step had to move with it, as Runs no
longer has the menu.

## Covers

- shell.rail-entry-window
- studio-click-test.rail-entry-window-step
