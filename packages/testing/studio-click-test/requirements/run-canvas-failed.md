# studio-click-test.run-canvas-failed

- Status: active
- Since: unreleased
- Source: HAL-21965, the click step for the runs table's rows (`runs.runs-table-rows`, Nora's reviews of #7295 and #7361), a failed run on its canvas (`runs.run-canvas-looks`, Nora's review of #7295) and for a narrow content pane keeping the run page (`runs.run-canvas`, Nora's review of #7227)

When the failed run on its canvas step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), open Runs from Places, wait up to 30 seconds for the Runs list's text filter in the window's list column, and wait up to 30 seconds for the runs table in the content pane. While Support reply's and Weekly report's runs are both today, it shall read the table's rows (`runs.runs-table-rows`): the first row's first cell shall have a `border-left-width` of `0px` and its last cell a `border-right-width` of `0px`, and where a row follows another row with no day's heading between them, the widest `border-top-width` of its cells' `::before` shall be `1px`. Where no row follows another row, the step's note shall say that no line between two runs was read. It shall then type "Weekly report" in the text filter, wait up to 30 seconds for a row, click the first row, and wait up to 30 seconds for the content pane to show the run on its workflow's canvas, an `aside` whose `h2` reads "Every step". It shall then wait up to 30 seconds for the run's failed banner as a strip, a `section` named "Run failed" in the content pane, and read that its left edge and width are within 1px of the content pane's header above it and that it is at least 48px high. Then it shall size the window to 1024 × 800, where the content pane is narrower than 720px, and wait up to 30 seconds for the run page's own visible `h1` in the content pane. It shall fail the step as `NO_RUNS` when Runs doesn't open, as `NO_RUNS_LIST` when the list has no text filter, as `NO_RUNS_TABLE` when the content pane shows no runs table, as `TABLE_ROWS_UNREAD` when the table's rows can't be read, as `ROWS_BOXED` when a day's rows have sides, as `NO_ROW_LINE` when the line between two runs of one day isn't 1px, as `NO_FAILED_RUN` when the filtered list has no row, as `RUN_NOT_ON_CANVAS` when the run doesn't show on its canvas, as `NO_FAILED_STRIP` when the strip doesn't show, as `STRIP_NOT_ACROSS` when it isn't as wide as the header from the same left edge, as `STRIP_TOO_LOW` when it is lower than 48px, and as `RUN_NOT_ON_PAGE` when the run page's `h1` doesn't show at 1024 wide. The step needs the notice bell's step, whose Weekly report run fails. It shall give the window its size back afterwards.

## Examples

- Given Weekly report's failed run on its canvas with a 52px strip as wide as the header, and the run page at 1024 wide,
  then the step passes and gives the window its 800 × 600 back.
- Given a runs table whose first row's cells have 1px sides,
  then the step fails as `ROWS_BOXED` before it types the filter.
- Given a runs table where no day lists two runs,
  then the step reads no line, and its note says so.
- Given a list with no Weekly report run,
  then the step fails as `NO_FAILED_RUN`.
- Given a failed run on its canvas with no "Run failed" strip,
  then the step fails as `NO_FAILED_STRIP`.
- Given a strip 16px in from the header's left edge,
  then the step fails as `STRIP_NOT_ACROSS`.
- Given a strip 40px high,
  then the step fails as `STRIP_TOO_LOW`.
- Given a run that stays on its canvas at 1024 wide,
  then the step fails as `RUN_NOT_ON_PAGE`.
