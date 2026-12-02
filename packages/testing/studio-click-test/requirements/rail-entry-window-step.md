# studio-click-test.rail-entry-window-step

- Status: active
- Since: unreleased
- Source: HAL-22569, the click step for a rail entry's own window (`shell.rail-entry-window`, `studio.src-tauri.focused-apps`; HAL-20673 rail flows, lines 37 and 39); on Inbox since HAL-22694

When the rail entry window step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, close an Inbox window that an earlier step left open by closing its frame, `Halonic Inbox.exe`, as its close button does and waiting up to 30 seconds for the frame to end, and count the open windows. It shall then right-click Inbox on the icon rail and click the menu's "Open in new window", each waiting up to 30 seconds to show, and wait up to 30 seconds for a window the shell labels `inbox`. The step shall pass when that window's title is "Inbox · <workspace> · Halonic Inbox", it shows no icon rail, and, after the same menu item is picked again on Studio's window, there is one window more than at the start and not two. Whatever it found, it shall close Inbox's window the same way and go back to Studio's window, so the desktop app doesn't reopen it at its next start. It shall give the window its size back. It shall read the name "Inbox" from `screenText`, and shall run right after the agent sandbox step and right before the tablet rail step. It shall fail as `NO_INBOX_IN_RAIL` when the rail lacks Inbox, as `NO_MENU` when the right-click shows no "Open in new window", as `NO_WINDOW` when no `inbox` window opens, naming the open windows' labels and what Studio's page logged as errors, as `WRONG_TITLE` with the title it read, as `RAIL_SHOWN` when the window shows the icon rail, and as `SECOND_WINDOW` with the counts when picking the item again opened another window.

## Examples

- Given the desktop app on Acme,
  when the step opens Inbox from the rail's menu twice,
  then one Inbox window titled "Inbox · Acme · Halonic Inbox" opens, the step passes, and the window is closed again.
- Given a Studio whose second pick opens another window,
  then the step fails as `SECOND_WINDOW` and closes the Inbox window.
- Given a Studio whose Inbox window shows the rail,
  then the step fails as `RAIL_SHOWN`.
- Given a Studio with no menu on Inbox,
  then the step fails as `NO_MENU` and opens no window.
