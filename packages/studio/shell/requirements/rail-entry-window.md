# shell.rail-entry-window

- Status: active
- Since: unreleased
- Source: HAL-22569, plan approved on HAL-22566; offered for Messenger and Inbox only since HAL-22694, until HAL-22634; HAL-20673 rail flows, lines 37 to 42; the windows in `studio.src-tauri.focused-apps`

Where the host can open windows (the desktop app), when the person right-clicks the Messenger or Inbox entry, or presses Shift F10 or the Menu key on it, the shell shall open the entry's menu with one item, "Open in new window". The palette shall offer "Open <sub-app> in new window" for each of the two the rail shows. The other entries shall have no menu and no palette command until their own windows are granted the commands that open a workspace (HAL-22634). Where the host can't open windows, as in a browser or on a phone, neither shall show.

When the person picks either, the shell shall ask the host to open the sub-app's own window on the workspace Studio's window has open; the host keeps one window per sub-app and brings it forward when it is open already.

A sub-app's own window shall show the focused app a feature added for it, where one did (`shell.focused-apps`). Otherwise the shell shall build the window from the rail entry itself: the page the entry opens and, from 900px, that page's own list beside it, on the focused app's frame, without the rail, tabs or status bar, titled as a focused app is. The window shall show the sub-app whether or not the entry's rule holds for the folder; the page then shows its own empty state. Studio's rail shall not change.

When a page in a sub-app's own window opens a page the sub-app holds, such as a run in Runs, the window shall show it. When it opens a page of another sub-app, the window shall send it to Studio's window, which opens it in its active tab, named as Studio names it, and comes forward. A sent page Studio can't name shall open nothing and say so in the console.

## Examples

- Given the desktop app on Acme,
  when the person right-clicks Inbox in the rail and picks "Open in new window",
  then Halonic opens the Inbox window, titled "Inbox · Acme · Halonic Inbox", with no rail.
- Given the Inbox window open,
  when the person picks "Open in new window" on Inbox again,
  then the same window comes forward and no second one opens.
- Given the desktop app on Acme,
  when the person right-clicks Runs or Home in the rail,
  then no menu opens, and the palette has no "Open Runs in new window".
- Given Halonic served in a browser,
  when the person right-clicks Inbox in the rail,
  then no menu opens, and the palette has no "Open Inbox in new window".
- Given a folder whose Runs rule doesn't hold,
  when the Runs window draws,
  then it still shows Runs' page.
- Given the Runs window,
  when its page opens the agent Sorter,
  then Studio's window opens "Agent Sorter" in its active tab and comes forward, and the Runs window stays on Runs.
