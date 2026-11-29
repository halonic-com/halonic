# studio-click-test.home-list-column

- Status: active
- Since: unreleased
- Source: HAL-21059, the click step for `shell.home-view` that the review of #7141 asked for

When the Home list column step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), open Home, pick Studio in the sidebar's Studio | Files switch when it shows, wait up to 30 seconds for Home's view to draw its list in the window's list column (an element inside the scroll area, `data-place-list-scroll`, of `data-place-list="home"`), and count that column and any list column the active tab's page draws itself. It shall fail the step as `NO_HOME` when Home doesn't open, as `NO_HOME_LIST` when Home's view draws nothing in the window's list column within that wait, as `HOME_LIST_COLUMNS` unless the window holds that column once and the page none, and as `HOME_LIST_PLACE`, naming the edges, unless the column is wider than 0, starts after the 64px rail and ends no later than where the page starts, to within a pixel. It shall give the window its size back afterwards.

## Examples

- Given a list column from 64px to 444px and a page from 452px,
  then the step passes.
- Given a page that also draws a list column of its own,
  then the step fails as `HOME_LIST_COLUMNS`.
- Given a list column that runs over the page, or starts over the rail, or reads 0 wide,
  then the step fails as `HOME_LIST_PLACE`.
- Given a Home that draws its list only after a moment,
  then the step waits for it and passes.
- Given a window whose list column shows its box but never Home's list,
  then the step fails as `NO_HOME_LIST`.
- Given a window where Home can't be opened,
  then the step fails as `NO_HOME`, and the window is 800 × 600 again.
