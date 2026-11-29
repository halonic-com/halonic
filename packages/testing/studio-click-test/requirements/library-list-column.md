# studio-click-test.library-list-column

- Status: active
- Since: unreleased
- Source: HAL-21710, the click step for `library.list-column` that the review of #7142 (HAL-21062) left to a follow-up; one list column per place, HAL-21050

When the Library list column step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), click the Inbox and then Library on the rail, so that Library's click opens the Library's page whichever page the tab held, wait up to 30 seconds for the list pane (`data-pane="list"`) in the window's list column for the Library (`data-place-list="library"`), where a wide window draws the Library's list (`library.list-column`), then up to 30 seconds for the content pane (`data-pane="content"`) in the active tab's page, and read the list's width. It shall fail the step as `NO_LIBRARY_IN_RAIL` when the rail shows no Library, as `NO_LIST_PANE` when the window's list column shows no Library list pane within that wait, as `NO_LIBRARY_PAGE` when the active tab's page shows no content pane within that wait, as `TWO_LIST_COLUMNS` when the active tab's page, leaving out the hidden pages of earlier tabs, draws a list pane too, and as `LIST_COLUMN_WIDTH`, naming the width, unless the list is wider than 0 and at most 380px, to within a pixel. A rail without the Inbox shall not fail the step. It shall give the window its size back afterwards.

## Examples

- Given a 340px Library list in the window's list column, a content pane in the page and no list pane there,
  then the step passes.
- Given a 380px list in the window's list column,
  then the step passes.
- Given a 381px list,
  then the step passes, as the width is read to within a pixel.
- Given a 382px list,
  then the step fails as `LIST_COLUMN_WIDTH`.
- Given a 1000px list,
  then the step fails as `LIST_COLUMN_WIDTH`.
- Given a list that reads 0 wide,
  then the step fails as `LIST_COLUMN_WIDTH`.
- Given a list in the window's list column and one in the page too,
  then the step fails as `TWO_LIST_COLUMNS`.
- Given a window's list column with no Library list,
  then the step fails as `NO_LIST_PANE`.
- Given the Library's list in the window's list column and a page with no content pane,
  then the step fails as `NO_LIBRARY_PAGE`.
- Given a list drawn at once and a page that shows its content pane only after a moment,
  then the step waits for the content pane before it looks for a list pane in the page, and passes.
- Given a Library that draws its panes only after a moment,
  then the step waits for them and passes.
- Given a rail with no Inbox,
  then the step clicks Library and goes on.
- Given a rail with no Library,
  then the step fails as `NO_LIBRARY_IN_RAIL`, and the window is 800 × 600 again.
