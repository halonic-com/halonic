# shell.list-column-sections

- Status: active
- Since: unreleased
- Source: HAL-20673 rail flows, line 2a ("Pull requests becomes a section of Changes' list"); HAL-21406 flow check, item 3; HAL-21417; the Studio | Files switch stays above a place's list, HAL-21629 (decided on HAL-21653 and HAL-21641); HAL-21060 (the maintainer's choice (a): an entry page's places are rows too)

Where a rail entry holds places besides the page it opens, and that page, a place's or the one the entry brings itself (`shell.rail-entry-page`), has its own list column, the list column shall show those places as rows below the page's list, each with its name, icon and signal, under no group heading, unlike the Places list (`shell.sidebar-places`). While that list column shows, the window shall list each of those places once, in that section. While the active tab shows one of those places, the desktop window is at least 900px wide and the list is a place's, the list column shall show that list and mark that place's row as where you are only while no view other than Studio is picked on the sidebar's switch (`shell.sidebar-switch`); while another view is picked, it shall show that view, as `shell.rail-frame` says. While the active tab shows one of those places, the desktop window is at least 900px wide and the list is that of a page the entry brings, the list column shall show that list and mark that place's row as where you are, whatever view is picked on the switch. While the active tab shows one of those places, the list shall mark none of its own items open. When the person picks an item in that list while the active tab shows one of those places, the window shall open the entry's page in the active tab, under the place's name or, for a page the entry brings, the entry's label, with that item open. When the person clicks a section row, the window shall open its place in the active tab; a Ctrl-click or a middle-click shall open it in a new tab.

## Examples

- Given Changes holds Pull requests and Changes has its own list column,
  when the active tab shows Changes in a window 1280px wide,
  then the list column shows the Changes list and, below it, a Pull requests row with its icon and "! 2" signal, no "Team" heading, and no other Pull requests link in the window.
- Given the same window,
  when the person clicks the Pull requests row,
  then the active tab shows Pull requests, the list column still shows the Changes list, and the Pull requests row is marked as where you are.
- Given the active tab shows Pull requests in a window 1280px wide with the Files view on the switch,
  when the person picks Files on the switch,
  then the list column shows the Files view and no Changes list; and when the person picks Studio again,
  then the list column shows the Changes list with the Pull requests row marked as where you are.
- Given the person picked a change on Changes, then clicked the Pull requests row,
  when the list column is drawn,
  then it marks no change open; and when the person picks a change there,
  then the active tab shows Changes with that change open.
- Given Messenger's rail entry brings its own page with a list column (`shell.rail-entry-page`) and holds Spend and seats,
  when the active tab shows Messenger in a window 1280px wide,
  then the list column shows Messenger's list and, below it, a Spend and seats row, and no other Spend and seats link in the window.
- Given the same window,
  when the person clicks the Spend and seats row,
  then the active tab shows Spend and seats, the list column still shows Messenger's list, and the row is marked as where you are.
- Given the active tab shows Spend and seats in that window,
  when the person picks a row in Messenger's list,
  then the active tab shows Messenger's page, in a tab named "Messenger", with that row open.
- Given the person picked Files on the switch while on Changes, in a window 1280px wide,
  when the active tab shows Spend and seats,
  then the list column shows Messenger's list once, with the Spend and seats row marked as where you are, and no Files view.
- Given the active tab shows Pull requests in a window 800px wide,
  when the person opens the Places drawer,
  then it shows the places, as `shell.rail-frame` says.
