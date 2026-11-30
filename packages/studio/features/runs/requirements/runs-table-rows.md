# runs.runs-table-rows

- Status: active
- Since: unreleased
- Source: HAL-22134, from Noah's design check HAL-21867 (point 1); design HAL-20742, `SCREENS.md` (final) section 2, picture `runs-a-table`

While the Runs page's content pane shows the runs table (`runs.runs-table`), the table shall draw its rows flat on the pane, with no border or rounded box around a day's rows: a hairline shall part each row from the next, and each day's heading shall stand on the pane above its rows. The table's loading rows shall stand on the pane in the same way.

## Examples

- Given three failed runs on three days and the Failed filter on,
  when the pane shows the table,
  then each day's heading stands over its one row with no box round it.
- Given two runs today,
  when the pane shows the table,
  then a hairline parts the two rows.
