# shell.list-column-sections

- Status: active
- Since: unreleased
- Source: HAL-20673 rail flows, line 2a ("Pull requests becomes a section of Changes' list"); HAL-21406 flow check, item 3; HAL-21417; the Studio | Files switch stays above a place's list, HAL-21629 (decided on HAL-21653 and HAL-21641)

Where a rail entry holds places besides the place it opens, and that place has its own list column, the list column shall show those places as rows below the page's list, each with its name, icon and signal, under no group heading, unlike the Places list (`shell.sidebar-places`). While that list column shows, the window shall list each of those places once, in that section. While the active tab shows one of those places, the desktop window is at least 900px wide and no view other than Studio is picked on the sidebar's switch (`shell.sidebar-switch`), the list column shall show the list of the page the entry opens, and shall mark that place's row as where you are. While a view other than Studio is picked, the list column shall show that view, as `shell.rail-frame` says. While the active tab shows one of those places, the list shall mark none of its own items open. When the person picks an item in that list while the active tab shows one of those places, the window shall open the entry's page in the active tab with that item open. When the person clicks a section row, the window shall open its place in the active tab; a Ctrl-click or a middle-click shall open it in a new tab.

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
  when the active tab shows Messenger or Spend and seats,
  then no section rows show, and Spend and seats keeps the places beside it, until an entry's page can be opened by name.
- Given the active tab shows Pull requests in a window 800px wide,
  when the person opens the Places drawer,
  then it shows the places, as `shell.rail-frame` says.
