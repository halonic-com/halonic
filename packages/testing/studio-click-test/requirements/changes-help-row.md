# studio-click-test.changes-help-row

- Status: active
- Since: unreleased
- Source: HAL-21703: the click step for the Help row below a list in the window's list column (`shell.help-menu`; decided on HAL-21635, option a, and HAL-21702)

When the Changes Help row step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, open Changes, and wait up to 30 seconds for the window's list column to show Changes' list. It shall wait up to 10 seconds for a "Help" row among the rows below that list, and, where those rows hold a "Pull requests" row, check that "Help" comes after it. It shall click the row, wait up to 10 seconds for its menu to open, press Escape, and pass when the menu has closed within 10 seconds, and give the window its size back whatever it found. It shall fail as `NO_CHANGES` when Changes doesn't open, as `NO_CHANGES_LIST` when the list column doesn't show Changes' list, as `NO_HELP_ROW` when no "Help" row shows below the list, as `HELP_ABOVE_SECTIONS` when "Help" isn't after the "Pull requests" row, as `HELP_NOT_CLICKED` when the row can't be clicked, as `NO_HELP_MENU` when the click opens no menu, and as `HELP_MENU_STAYED_OPEN` when Escape leaves the menu open. The step shall read "Help" from the shell's Places list and "Pull requests" from the shell's place names, so a copy change moves the step with it.

## Examples

- Given Changes' list with a Pull requests row and Help below it, whose menu opens and closes with Escape,
  then the step passes, and the window is 800 × 600 again.
- Given a Changes list column with no Help row below its list,
  then the step fails as `NO_HELP_ROW`.
- Given a Help row that comes before the Pull requests row,
  then the step fails as `HELP_ABOVE_SECTIONS`.
- Given a Help row whose menu stays open after Escape,
  then the step fails as `HELP_MENU_STAYED_OPEN`.
