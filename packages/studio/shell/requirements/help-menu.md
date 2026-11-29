# shell.help-menu

- Status: active
- Since: unreleased
- Source: HAL-13433 (first-run build 5, build notes 4; first-run-flow 10.2 R8); first-run-progress 4.5 (HAL-7986), "the one Help place"; the Help row below a list in the window's list column, HAL-21703 (decided on HAL-21635, option a, and HAL-21702)

The shell shall let a feature add a group of items to the Help menu only through the point `help.add`. Where any group has items, the sidebar shall show **Help** just above **Settings**, under the same divider, as a button that opens the Help menu. While the window's list column shows a list in place of the places (`shell.rail-frame`, `shell.home-view`, `shell.rail-entry-page`), the sidebar shall show the Help row, and the Settings row where it has one, below that list and the rows of the places the list lists (`shell.list-column-sections`), under the line that ends the list, with the divider only between those rows and **Help**. The menu shall list each group's items in the groups' `order`, then `id`, under the group's title when it has one, with a divider between groups, and an item's description, when it has one, wrapped under its label and describing it, and picking an item shall call its `run`. A group with no items now shall be left out, and with none left the sidebar shall show no Help row. When a group says its items changed, the sidebar shall read them again. A group whose items can't be read shall be reported and left out, and the other groups shall stay.

## Examples

- Given _first-run_ adds the group "First run" with **Show the guide again** and **Start over**,
  when the user opens **Help** in the sidebar,
  then the menu shows the heading "First run" over the two items.
- Given two groups, "Check this computer" (order 10, no title) and "First run" (order 20),
  when the menu opens,
  then **Check this computer** comes first, then a divider, then "First run" and its items.
- Given **Start over** has the description "Copies Acme to a new folder and begins again at the first step. Your old copy stays where it is.",
  when the menu opens,
  then the whole sentence shows under **Start over**, wrapped and not cut.
- Given every group has no items now,
  when the sidebar draws,
  then there is no Help row.
- Given the active tab shows Changes in a window 1280px wide, where the list column shows Changes' list with a Pull requests row below it,
  when the window is drawn,
  then **Help** shows below the Pull requests row, under a divider, and opens the same menu.
- Given the active tab shows the Inbox in that window, whose list lists no place,
  when the window is drawn,
  then **Help** shows right under the line that ends the Inbox's list.
- Given the active tab shows Code's page or Home with a view in that window,
  when the window is drawn,
  then **Help** shows below that list too.
