# studio-click-test.inbox-list-column

- Status: active
- Since: unreleased
- Source: HAL-20772, the click step for `inbox.list-column` that the review of #6866 (HAL-20731) left to a follow-up

When the Inbox list column step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), open the Inbox from Places, wait up to 30 seconds for the list pane (`data-pane="list"`) in the active tab's page, leaving out the hidden pages of earlier tabs, and read its width and that of the page that holds it. It shall fail the step as `NO_INBOX` when the Inbox doesn't open, as `NO_LIST_PANE` when the Inbox shows no list pane within that wait, and as `LIST_COLUMN_WIDTH`, naming both widths and the expected one, unless the page is wider than 0 and the list is 34 % of the page's width, at most 380px, to within a pixel. It shall give the window its size back afterwards.

## Examples

- Given a 1000px page with a 340px list,
  then the step passes.
- Given a 1200px page with a 380px list,
  then the step passes.
- Given a 1000px page with a list that fills it,
  then the step fails as `LIST_COLUMN_WIDTH`.
- Given an Inbox that draws its list pane only after a moment,
  then the step waits for it and passes.
- Given a page and a list that read 0 wide,
  then the step fails as `LIST_COLUMN_WIDTH`.
- Given Places with no Inbox,
  then the step fails as `NO_INBOX`, and the window is 800 × 600 again.
- Given an Inbox with no list pane,
  then the step fails as `NO_LIST_PANE`.
