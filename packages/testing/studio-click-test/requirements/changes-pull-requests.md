# studio-click-test.changes-pull-requests

- Status: active
- Since: unreleased
- Source: HAL-21417: the click step for `shell.list-column-sections`, Pull requests as a section of Changes' list (HAL-20673 rail flows, line 2a)

When the Changes pull requests step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), put it on the workspace with no Settings over it, open Changes, and wait up to 30 seconds for a "Pull requests" row below the list in Changes' list column. It shall click that row, then wait up to 10 seconds for the list column to still show Changes' list with the "Pull requests" row marked as where you are. It shall pass when, after that, no sidebar list outside Changes' list column lists "Pull requests", and give the window its size back whatever it found. It shall fail as `NO_CHANGES` when Changes doesn't open, as `NO_PULL_REQUESTS_SECTION` when the row doesn't show, as `PULL_REQUESTS_NOT_OPENED` when the row can't be clicked, as `CHANGES_LIST_LEFT` when the list column no longer shows Changes' list with the row marked, and as `PULL_REQUESTS_IN_SIDEBAR` when the sidebar still lists "Pull requests". The step shall read "Pull requests" from the shell's place names, so a copy change moves the step with it.

## Examples

- Given Changes' list with a Pull requests row that stays marked after the click,
  then the step passes, and the window is 800 × 600 again.
- Given a Changes list column with no Pull requests row,
  then the step fails as `NO_PULL_REQUESTS_SECTION`.
- Given a list column that shows the places again after the click,
  then the step fails as `CHANGES_LIST_LEFT`.
- Given a sidebar beside the list column that still lists Pull requests,
  then the step fails as `PULL_REQUESTS_IN_SIDEBAR`.
