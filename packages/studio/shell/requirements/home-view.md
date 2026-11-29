# shell.home-view

- Status: active
- Since: unreleased
- Source: HAL-20741; HAL-20617 build plan, phases P3 and P5; HAL-20673 rail flows, section 2; HAL-20773; one list column on Home, HAL-21059 (plan approved on HAL-21051; one shape for every list decided on HAL-21645, the Files case on HAL-21641; Code's switch and the Help row below a list follow on HAL-21703)

The shell shall let one feature set Home's view through `home.setView`, as two slots: a list column and a content pane. The shell shall own Home's layout, and the feature only fills the slots. While the desktop window is at least 900px wide, Home's rail entry is selected and no view other than Studio is picked on the sidebar's switch (`shell.sidebar-switch`), the shell shall show the list column in the window's list column, under the switch and in place of the places, as it shows a place's own list (`shell.rail-frame`), and Home's page shall be the content pane alone, so the window has one list column. While the desktop window is at least 900px wide and a view other than Studio is picked, the window's list column shall show that view, and Home's page shall draw the list column beside the content pane, about 34% of the page wide and at most 380px. While the desktop window is at least 900px wide, no view other than Studio is picked and a rail entry other than Home's is selected while the tab stays on Home, the window's list column shall keep that entry's places, and Home's page shall draw the list column the same way. The list shall scroll in its own area in the window's list column. The shell shall give the content pane Home's sections as the shell draws them, and give both slots the context of the feature that set them. The shell shall keep which item is open for each tab, as it does for a place, so that an item the list column opens shows in the content pane and stays open when the window crosses 900px. The content pane shall not be a second main landmark. While the window is narrower than 900px, the shell shall show one pane at a time in Home's page: the list column, or the open item under "Back to Home", which leads back to the list column. When an item opens in one pane, the shell shall move the focus to "Back to Home"; when it closes, the shell shall move the focus to that item's row, or to the first row if that row is gone, or to the list column's first control if it shows no row. Where the Studio shows the phone layout, the shell shall show Home's sections alone until the phone's own Home is designed. While no feature sets Home's view, the shell shall show Home's sections alone. If a second feature sets it, then the shell shall throw a `ShellError` that names both features.

## Examples

- Given no feature sets Home's view,
  when Home is shown,
  then it shows its sections alone, as before.
- Given _home_ sets Home's view,
  when Home is shown in a 1280px window,
  then one list column sits between the rail and the page, at most 380px wide, holding _home_'s list, and the page is _home_'s content pane, which holds Home's sections.
- Given _home_'s list column opens "triage",
  when the content pane draws again,
  then it gets "triage" as the open item.
- Given _home_'s list column opened "triage" in a 1280px window,
  when the window narrows past 900px and widens again,
  then "triage" stays open: under "Back to Home" while the window is narrow, and beside the list after.
- Given _home_ sets Home's view and Messenger has no page yet, in a 1280px window,
  when the person clicks Messenger while the active tab shows Home,
  then the list column keeps Messenger's places and Home's page draws _home_'s list beside the content pane, and a click on Home shows _home_'s list in the list column again.
- Given _home_ sets Home's view and the sidebar has a Files view, in a 1280px window,
  when Home is shown,
  then the list column shows the Studio | Files switch with Studio picked and _home_'s list under it.
- Given the same window with "triage" open,
  when the person picks Files on the switch,
  then the list column shows the Files view, and Home's page draws _home_'s list beside the content pane, which still shows "triage".
- Given _home_'s list holds more chats than the list column is tall, in a 1280px window,
  when the person scrolls the list,
  then the list scrolls inside the column, and the window doesn't scroll.
- Given _home_ sets Home's view and the window is 800px wide,
  when the person opens "triage" in the list column,
  then only the content pane shows, under "Back to Home", which shows the list column again.
- Given _home_ sets Home's view and the window is 800px wide,
  when the person opens "triage" from its row and then presses "Back to Home",
  then the focus is on "Back to Home" while "triage" is open, and on the "triage" row after.
- Given _home_ sets Home's view, the window is 800px wide and "triage" is open,
  when "triage" leaves the list and the person presses "Back to Home",
  then the focus is on the first row.
- Given _home_ sets Home's view, the window is 800px wide and the list column shows no row,
  when the person opens a new chat and presses "Back to Home",
  then the focus is on the list column's first control, "New chat".
- Given _home_ sets Home's view,
  when Home is shown on a phone,
  then it shows Home's sections alone.
- Given _home_ and _dashboard_ both set Home's view,
  when the Studio starts,
  then it fails with "Home's view is set by both "home" and "dashboard"".
