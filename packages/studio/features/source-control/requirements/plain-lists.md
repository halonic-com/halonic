# source-control.plain-lists

- Status: active
- Since: unreleased
- Source: the look check of #6910 (HAL-20951, part of the new design's build plan on HAL-20617); HAL-20958

The Changes page's list of changes and its History shall be the kit's `plain` List: rows without a box or lines between them, each row rounded with the muted fill on hover and on the current row, and a row with an icon or no picture at least 56px high with 6px above and below (`kit.plain-row-size`). The count of "Since your last version" shall be a chip with no "·" before it, in the kit's `end` heading layout (`kit.list-heading`): at the end of the heading's line, or on its own line under the name when the column is too narrow for both; the heading's name shall wrap rather than be cut.

## Examples

- Given three changed items,
  when the Changes page shows them,
  then their rows are rounded with no box or lines, each at least 56px high, and "3 items" is a chip after "Since your last version", with no "·": at the end of its line, or under it when the column is narrow.
- Given three versions in History,
  when the Changes page shows them,
  then their rows are rounded with no box or lines, each at least 56px high.
