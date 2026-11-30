# kit.list-flush-rounded

- Status: active
- Since: unreleased
- Source: HAL-22167, from the design check HAL-22150 of the Runs table; design HAL-20742, `SCREENS.md` (final) section 2 ("Row: at least 56 px, hairline below, the highlight under the pointer with 8 px corners")

When the kit's `List` has `flush="rounded"`, it shall draw its rows as a flush List's, with no outer border or radius and no box round a group, and in addition: every row's fill, on hover, on press, selected and current alike, shall have 8px corners at both ends of the row, and every row shall have a 1px `border` line below it, from 16px in under the row's first cell to the row's end, a group's last row and the List's last row too, with no line above any row. The lines shall be drawn as borders, so forced colours keep them, and not as a cell's own border, so they stay straight under the rounded cells. While a row has keyboard focus, its own line shall not be drawn, so the focus ring, which follows the 8px corners, keeps its whole bottom edge. While the List loads, each of its skeleton rows shall have the same line below it. A `plain` List shall win over it, and a List with `flush` alone, a phone's too, shall keep its square fills and its line above every row but the first.

## Examples

- Given a List with `flush="rounded"` and the groups Today (Sorter, Writer) and Yesterday (Checker),
  when it renders,
  then Sorter, Writer and Checker each have a line below them and none above, and no box is drawn.
- Given the same List,
  when the pointer is over Writer,
  then Writer's fill has 8px corners at its start and its end.
- Given a List with `flush="rounded"` whose rows have a More button,
  when it renders,
  then a row's main cell is rounded at its start, its More cell at its end, and the line runs straight under both.
- Given a List with `flush` on a phone,
  when it renders,
  then its fills are square, its first row has no line and its other rows have theirs above them.
