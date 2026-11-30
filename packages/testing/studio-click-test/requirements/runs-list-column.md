# studio-click-test.runs-list-column

- Status: active
- Since: unreleased
- Source: HAL-21158, the click step Liam asked for on HAL-21626: no agent host, the list column shows the workspace's runs and a row opens the run in the pane; HAL-21875, the run's close button (Nora's review of #7200)

When the Runs list column step runs, the click test shall make Studio's window wide (`studio-click-test.wide-window`), open Runs from Places, and wait up to 30 seconds for the Runs list (`data-part="runs-list"`) in the window's list column (`data-place-list`), where a wide window draws it (`runs.list-column`). When the list shows a run, the click test shall click its first row and wait up to 30 seconds for the active tab's content pane to show a run in place of the runs table. When the run shows, the click test shall press the "Close the run" button in the run's header and wait up to 30 seconds for the runs table to show in the content pane again. It shall fail the step as `NO_RUNS` when Runs doesn't open, as `NO_RUNS_LIST` when the window's list column shows no Runs list within that wait, as `TWO_LIST_COLUMNS` when the active tab's page, leaving out the hidden pages of earlier tabs, draws a list column too, as `RUN_NOT_IN_PANE` when the clicked run doesn't show in the content pane, as `NO_CLOSE_BUTTON` when the run's header in the content pane has no "Close the run" button, and as `TABLE_NOT_BACK` when the runs table doesn't show in the content pane within 30 seconds of pressing it. With no run listed, the step shall pass and say that no run was opened. It shall give the window its size back afterwards.

## Examples

- Given a Runs list in the window's list column with a run, and none in the page,
  when the step clicks the run and then the run's "Close the run",
  then the content pane shows the run, then the runs table again, and the step passes.
- Given a Runs list with no run,
  then the step passes and says no run was opened.
- Given a Runs list in the window's list column and a list column in the page too,
  then the step fails as `TWO_LIST_COLUMNS`.
- Given a window's list column with no Runs list,
  then the step fails as `NO_RUNS_LIST`.
- Given a run whose page doesn't replace the runs table,
  then the step fails as `RUN_NOT_IN_PANE`.
- Given Places with no Runs,
  then the step fails as `NO_RUNS`.
- Given a run in the content pane with no "Close the run" in its header,
  then the step fails as `NO_CLOSE_BUTTON`.
- Given a run whose "Close the run" doesn't bring the runs table back,
  then the step fails as `TABLE_NOT_BACK`.
