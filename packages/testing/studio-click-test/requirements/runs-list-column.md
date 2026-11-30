# studio-click-test.runs-list-column

- Status: active
- Since: unreleased
- Source: HAL-21158, the click step Liam asked for on HAL-21626: no agent host, the list column shows the workspace's runs and a row opens the run in the pane; HAL-21875, the run's close button (Nora's review of #7200); HAL-21965, the run on its canvas and the looks of the canvas and the table (Nora's reviews of #7212, #7292 and #7295)

When the Runs list column step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), open Runs from Places, and wait up to 30 seconds for the Runs list (`data-part="runs-list"`) in the window's list column (`data-place-list`), where a wide window draws it (`runs.list-column`). When the list shows a run, the click test shall click its first row and wait up to 30 seconds for the active tab's content pane to show a run in place of the runs table. When the run shows, the click test shall check that it is on its workflow's canvas (`runs.run-canvas`): the content pane has an `aside` whose `h2` reads "Every step". It shall then read the canvas in the page: the docked card's `h2`s (Every step and Details) shall have the same `font-size`, `font-weight` and `text-transform`, which is `uppercase` (`runs.run-canvas-looks`); with two or more step marks (`data-step-mark`) drawn, leaving out a mark with no size, Every step's line (`data-part="step-line"`) shall be 1px wide and its top and bottom within 1px of the middles of the first and last marks; the canvas shall draw at least one arrow, each arrow the run went along (`data-taken`) with a `stroke-width` of 2 and every other arrow 1.5 (`workflows.canvas.run-look`); and at least one step card shall have a status dot, each dot's width against its card's 18 : 200 within 0.005, and its centre within 1.5px at the card's scale of the card's top-right corner. When the run shows, the click test shall press the "Close run" button in the run's header and wait up to 30 seconds for the runs table to show in the content pane again. When the runs table is back, the click test shall read its rows (`runs.runs-table-rows`): the first row's first cell shall have a `border-left-width` of `0px` and its last cell a `border-right-width` of `0px`, and where a row follows another row with no day's heading between them, the widest `border-top-width` of its cells' `::before` shall be `1px`. It shall fail the step as `NO_RUNS` when Runs doesn't open, as `NO_RUNS_LIST` when the window's list column shows no Runs list within that wait, as `TWO_LIST_COLUMNS` when the active tab's page, leaving out the hidden pages of earlier tabs, draws a list column too, as `RUN_NOT_IN_PANE` when the clicked run doesn't show in the content pane, as `RUN_NOT_ON_CANVAS` when the content pane has no `aside` headed Every step, as `CANVAS_UNREAD` when the page can't be read, as `CARD_HEADINGS_DIFFER`, `NO_STEP_LINE` or `STEP_LINE_OFF` when the docked card's headings or line aren't drawn so, as `NO_ARROWS` or `ARROW_WIDTHS_OFF` when the arrows aren't, as `NO_STATUS_DOT`, `DOT_SIZE_OFF` or `DOT_OFF_CORNER` when the dots aren't, as `NO_CLOSE_BUTTON` when the run's header in the content pane has no "Close run" button, and as `TABLE_NOT_BACK` when the runs table doesn't show in the content pane within 30 seconds of pressing it, as `TABLE_ROWS_UNREAD` when the table's rows can't be read, as `ROWS_BOXED` when a day's rows have sides, and as `NO_ROW_LINE` when the line between two runs of one day isn't 1px. With no run listed, the step shall pass and say that no run was opened. It shall give the window its size back afterwards.

## Examples

- Given a Runs list in the window's list column with a run, and none in the page,
  when the step clicks the run and then the run's "Close run",
  then the content pane shows the run, then the runs table again, and the step passes.
- Given a Runs list with no run,
  then the step passes and says no run was opened.
- Given a Runs list in the window's list column and a list column in the page too,
  then the step fails as `TWO_LIST_COLUMNS`.
- Given a window's list column with no Runs list,
  then the step fails as `NO_RUNS_LIST`.
- Given a run whose page doesn't replace the runs table,
  then the step fails as `RUN_NOT_IN_PANE`.
- Given a run whose page replaces the runs table with no Every step card,
  then the step fails as `RUN_NOT_ON_CANVAS`.
- Given a run on its canvas whose arrows the page reads as none,
  then the step fails as `NO_ARROWS` before it closes the run.
- Given a run on its canvas whose dot is 10 : 200 of its card,
  then the step fails as `DOT_SIZE_OFF`.
- Given a runs table whose first row's cells have 1px sides once the run is closed,
  then the step fails as `ROWS_BOXED`.
- Given Places with no Runs,
  then the step fails as `NO_RUNS`.
- Given a run in the content pane with no "Close run" in its header,
  then the step fails as `NO_CLOSE_BUTTON`.
- Given a run whose "Close run" doesn't bring the runs table back,
  then the step fails as `TABLE_NOT_BACK`.
