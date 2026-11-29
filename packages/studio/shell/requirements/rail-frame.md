# shell.rail-frame

- Status: active
- Since: unreleased
- Source: HAL-20676 (P3 of the HAL-20617 build plan); HAL-20673 rail flows, lines 1 to 7 and 2a, revision 2; one list column per place, HAL-21050 (plan approved on HAL-21051); an item kind's list column, HAL-21069 (plan approved on HAL-21068); the Studio | Files switch stays above a place's list, HAL-21629 (decided on HAL-21653 and HAL-21641); the switch stays above an item kind's list too, HAL-21703 (decided on HAL-21635, option a, and HAL-21702)

The Studio window shall show the icon rail on the desktop at the window's left edge, before the sidebar, with the entries the open folder's facts show. Where the app gives no folder facts, the window shall show the entries of a workspace project with items. When the folder facts change, the window shall show the entries the new facts show. While the active tab is in an entry whose rule no longer holds, the window shall keep showing that entry. When the person clicks a rail entry, the rail shall mark that entry selected until the active tab moves into another entry. The window's rail shall name the places the list column beside it leaves out: those another entry holds, shown or hidden, so the column keeps the selected entry's places and the places no entry holds. While no entry is selected, the rail shall name no place to leave out. The sidebar beside the rail shall list only the places the rail doesn't leave out, and shall keep listening to the signals of those it leaves out. While the active tab shows a place that has its own list column, the desktop window is at least 900px wide and no view other than Studio is picked on the sidebar's switch (`shell.sidebar-switch`), the list column shall keep the switch and show that place's list under it, in place of the places, and the place's page shall leave the list out. While a view other than Studio is picked, the list column shall show that view, and the place's page shall draw its own list. While the window is narrower than 900px, the Places drawer shall keep the places, and the place's page shall draw its own list. The window shall keep one open item for each tab's place, which the list column and the page share, so that a row picked in the list column opens in the page and the open item stays when the window crosses 900px. When a tab closes, the window shall drop that tab's open items. While the active tab shows an item whose kind has its own list column, the desktop window is at least 900px wide and no view other than Studio is picked on the sidebar's switch, the list column shall keep the switch and show that kind's list under it, in place of the places, and the item's page shall leave its own list out. While a view other than Studio is picked, the list column shall show that view, and the item's page shall draw its own list. While the window is narrower than 900px, the item's page shall draw its own list. The window shall keep the item page's open item for each tab under the item's location key, which the list column and the page share.

## Examples

- Given Library holds Agents and Inbox holds the Inbox,
  when the active tab shows Agents,
  then the column keeps Agents and leaves out the Inbox.
- Given a feature's entry that holds Team and opens no page yet,
  when the person clicks it while the active tab shows Home,
  then the tab still shows Home, that entry is selected and the column keeps Team.
- Given the person clicked that entry,
  when the active tab moves to the Inbox,
  then Inbox is selected.
- Given Runs shows only while runs are recorded,
  when the folder facts change to say a run is recorded,
  then the rail shows Runs.
- Given the Inbox's place is left out,
  when its waiting count changes,
  then the sidebar still hears it, so the Inbox shows its count as soon as it is listed again.
- Given the active tab shows the Search page,
  when the rail is shown,
  then the column keeps every place.
- Given the active tab shows Changes, which has its own list column, in a window 1280px wide,
  when the window is drawn,
  then one list column sits between the rail and the page, at most 380px wide, holding the Changes list, and the page draws no list.
- Given the same tab in a window 1280px wide with the Files view on the switch,
  when the window is drawn,
  then the list column shows the Studio | Files switch with Studio picked and the Changes list under it.
- Given the same tab and window,
  when the person picks Files on the switch,
  then the list column shows the Files view, and the Changes page draws its own list beside its content.
- Given the same tab in a window 800px wide,
  when the person opens the Places drawer,
  then it shows the places, and the page draws the Changes list itself.
- Given the person picked a change in the list column,
  when the window narrows past 900px and widens again,
  then the page still shows that change, and the list marks it.
- Given two tabs on Changes, each with a change open,
  when one tab closes,
  then the other keeps its open change.
- Given the active tab shows Code's page, an item whose kind has its own list column, in a window 1200px wide,
  when the window is drawn,
  then one list column sits between the rail and the page, holding Code's file tree, and the page draws no tree.
- Given the same tab in a window 1200px wide with the Files view on the switch,
  when the window is drawn,
  then the list column shows the Studio | Files switch with Studio picked and Code's file tree under it.
- Given the same tab and window,
  when the person picks Files on the switch,
  then the list column shows the Files view, and Code's page draws its own tree beside its content pane.
- Given the same tab in a window 800px wide,
  when the window is drawn,
  then the Places drawer keeps the places, and Code's page draws its own tree.
