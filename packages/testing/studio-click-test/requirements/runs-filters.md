# studio-click-test.runs-filters

- Status: active
- Since: unreleased
- Source: HAL-21418, the click step for `runs.app-filters`

When the Runs filters step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), open Runs from Places, wait up to 30 seconds for the "Search runs" text filter in the window's list column, where a wide window draws the Runs list (`runs.list-column`), count the list's rows, type text no run holds, and wait up to 10 seconds for "No runs match these filters." in the list column, as the table and the screen reader's announcement say it too; it shall then press **Clear filters** in the list column and wait up to 10 seconds for the list to show as many rows as before. It shall fail the step as `NO_RUNS_PLACE` when Runs doesn't open, as `NO_RUNS_FILTERS` when the text filter doesn't show, as `NO_RUNS` when the list has no row, as `FILTER_KEEPS_RUNS`, naming how many rows are left, when the text leaves rows or the line doesn't show, and as `CLEAR_FILTERS_LEAVES_RUNS_OUT` when **Clear filters** doesn't show or doesn't bring every row back. It shall give the window its size back afterwards. It shall need the wait card step (`studio-click-test.wait-card-row`), whose run it filters, so a build that picks it runs that step first.

## Examples

- Given Runs with two rows, whose text filter leaves none for the typed text and shows them again on **Clear filters**,
  then the step passes.
- Given Runs with no text filter,
  then the step fails as `NO_RUNS_FILTERS`.
- Given Runs with no row,
  then the step fails as `NO_RUNS`.
- Given typed text that leaves one of two rows,
  then the step fails as `FILTER_KEEPS_RUNS`, naming "1 of 2 rows".
- Given typed text that leaves no row, with no no-match line in the list column,
  then the step fails as `FILTER_KEEPS_RUNS`.
- Given the no-match line with one row still listed,
  then the step fails as `FILTER_KEEPS_RUNS`.
- Given no **Clear filters** under the no-match line,
  then the step fails as `CLEAR_FILTERS_LEAVES_RUNS_OUT`.
- Given **Clear filters** that brings back one of two rows,
  then the step fails as `CLEAR_FILTERS_LEAVES_RUNS_OUT`.
- Given Places with no Runs,
  then the step fails as `NO_RUNS_PLACE`.
