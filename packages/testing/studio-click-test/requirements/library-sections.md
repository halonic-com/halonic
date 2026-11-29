# studio-click-test.library-sections

- Status: active
- Since: unreleased
- Source: HAL-21415: the click step for `shell.list-column-sections` on the Library, Agents, Workflows and Routines as sections of the Library's list (HAL-20673 rail flows, line 2a; HAL-21406 flow check, item 3)

When the Library sections step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, open the Inbox, then open Library from the rail (a click on the selected Library, as on a page it holds, leaves the tab as it is), and wait up to 30 seconds each for an "Agents", a "Workflows" and a "Routines" row below the list in the Library's list column. It shall click the "Agents" row, then wait up to 10 seconds for the list column to still show the Library's list with the "Agents" row marked as where you are. It shall pass when, after that, no sidebar list outside the Library's list column lists "Agents", "Workflows" or "Routines", and give the window its size back whatever it found. It shall fail as `NO_LIBRARY_SECTION` when one of the three rows doesn't show, as `AGENTS_NOT_OPENED` when the "Agents" row can't be clicked, as `LIBRARY_LIST_LEFT` when the list column no longer shows the Library's list with that row marked, and as `SECTION_IN_SIDEBAR` when the sidebar still lists one of the three. The step shall read the three names from the shell's place names, so a copy change moves the step with it.

## Examples

- Given the Library's list with Agents, Workflows and Routines rows, and an Agents row that stays marked after the click,
  then the step passes, and the window is 800 × 600 again.
- Given a Library list column with Agents and Workflows rows and no Routines row,
  then the step fails as `NO_LIBRARY_SECTION`, naming Routines.
- Given a list column that shows the places again after the click,
  then the step fails as `LIBRARY_LIST_LEFT`.
- Given a sidebar beside the list column that still lists Routines,
  then the step fails as `SECTION_IN_SIDEBAR`.
