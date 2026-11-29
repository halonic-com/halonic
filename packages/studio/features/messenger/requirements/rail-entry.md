# messenger.rail-entry

- Status: active
- Since: unreleased
- Source: HAL-20676 (P3 of the HAL-20617 build plan); HAL-20673 rail flows, line 14, revision 2; the phone's Messenger tab (HAL-21265, HAL-21388); Messenger's page in the Studio window (HAL-21389, HAL-21060)

The Messenger entry shall show in the icon rail while the open folder has items. The feature shall add the entry through the shell's `rail.add`, with its own name, icon and order (30), so the shell holds no list of them (`shell.rail-entries`). The entry shall open Messenger's page in the Studio window, at the key `messenger` (`phonePlaceTops.messenger`), the only page the phone's bottom navigation shows Messenger's tab for (`shell.phone-bars`). Messenger is no sidebar place, so the entry shall bring that page itself, with its list of chats for the window's list column, through `page` (`shell.rail-entry-page`).

## Examples

- Given a workspace project,
  when the rail's entries are listed,
  then Messenger shows.
- Given a code folder without items,
  when the rail's entries are listed,
  then Messenger is left out.
- Given a code folder with items,
  when the rail's entries are listed,
  then Messenger shows.
- Given the Messenger entry,
  when the page it opens is read,
  then it is Messenger's page, the one the phone's Messenger tab reads.
- Given the Messenger feature in a Studio window,
  when the window asks for the page at `messenger`,
  then it gets Messenger's page, with its list of chats for the window's list column.
