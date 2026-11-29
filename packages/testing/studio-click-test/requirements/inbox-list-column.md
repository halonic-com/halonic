# studio-click-test.inbox-list-column

- Status: active
- Since: unreleased
- Source: HAL-20772, the click step for `inbox.list-column` that the review of #6866 (HAL-20731) left to a follow-up; one list column per place, HAL-21061

When the Inbox list column step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), open the Inbox from Places, wait up to 30 seconds for the list pane (`data-pane="list"`) in the window's list column (`data-place-list`), where a wide window draws the Inbox's list (`inbox.list-column`), and read its width. It shall fail the step as `NO_INBOX` when the Inbox doesn't open, as `NO_LIST_PANE` when the window's list column shows no list pane within that wait, as `TWO_LIST_COLUMNS` when the active tab's page, leaving out the hidden pages of earlier tabs, draws a list pane too, and as `LIST_COLUMN_WIDTH`, naming the width, unless the list is wider than 0 and at most 380px, to within a pixel. It shall give the window its size back afterwards.

## Examples

- Given a 340px list in the window's list column and none in the page,
  then the step passes.
- Given a 380px list in the window's list column,
  then the step passes.
- Given a 1000px list,
  then the step fails as `LIST_COLUMN_WIDTH`.
- Given a list in the window's list column and one in the page too,
  then the step fails as `TWO_LIST_COLUMNS`.
- Given an Inbox that draws its list pane only after a moment,
  then the step waits for it and passes.
- Given a list that reads 0 wide,
  then the step fails as `LIST_COLUMN_WIDTH`.
- Given Places with no Inbox,
  then the step fails as `NO_INBOX`, and the window is 800 × 600 again.
- Given a window's list column with no Inbox list,
  then the step fails as `NO_LIST_PANE`.
