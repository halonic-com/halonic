# runs.runs-table-row-lines

- Status: active
- Since: unreleased
- Source: HAL-22167, from Noah's design check HAL-22150 of the runs table; design HAL-20742, `SCREENS.md` (final) section 2 ("Row: at least 56 px, hairline below, the highlight under the pointer with 8 px corners")

While the Runs page's content pane shows the runs table (`runs.runs-table`), each of the table's rows shall have a hairline below it, the last row of a day too, and a row's highlight under the pointer shall have 8px corners. The table's loading rows shall have the same hairline below each of them.

## Examples

- Given two runs today and one yesterday,
  when the pane shows the table,
  then each of the three rows has a hairline below it, today's second row too.
- Given the same table,
  when the pointer is over a row,
  then the row's highlight has 8px corners at both ends.
