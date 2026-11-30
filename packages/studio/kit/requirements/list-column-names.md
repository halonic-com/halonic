# kit.list-column-names

- Status: active
- Since: unreleased
- Source: HAL-21006 (the row of names the Runs table drew itself, halonic#6923); design HAL-20742 (`SCREENS.md` section 2)

Where a column of the kit's `List` has a `name`, while the List has rows and they draw their columns side by side (`kit.list-columns`), the List shall show one row of column names under its heading and above its rows and its groups' headings: at least 36px high, each name in `text-caption` and `fg-subtle` over its column, at that column's width and alignment and cut with an ellipsis, a column with no name leaving its place empty, and a 1px `border` line under the row from one edge of the List to the other. The names shall start where a row's columns start, also beside a checkbox column and a More column. While the rows stack their columns, on a phone, while the List loads and while it has no rows, the List shall show no row of names, and it shall take no room. The row of names shall be hidden from screen readers, which hear each row's `label`, shall take no focus, and shall stand outside the grid, whose rows, keys and selection stay as they are. With no `name` on any column, the List shall draw no row of names.

## Examples

- Given a List 992px wide with the columns status "Status", code "Run", main "What ran", text "Started by" and time "Started", and two runs,
  when it renders,
  then "Status", "Run", "What ran", "Started by" and "Started" stand over the columns at 120px, 64px, the rest, 192px and 96px, "Started" right-aligned, with a line under them.
- Given the same List 600px wide,
  when it renders,
  then the rows stack their columns and no names show.
- Given the same List with no runs and an Empty state,
  when it renders,
  then it shows the Empty state and no names.
- Given the same List where rows open and can be selected,
  when it renders 992px wide,
  then the names start after the checkbox column, where each row's status chip does.
- Given a screen reader on the same List,
  when it reads the grid,
  then it hears the rows' sentences and no column names.
