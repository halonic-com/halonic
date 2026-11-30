# kit.list-column-header

- Status: active
- Since: unreleased
- Source: Noah's design check of Runs and Inbox (HAL-21867, finding 7) and Sofia's UX check (HAL-21684, gaps X1, I1 and R7): the two list columns had different heads; the list header recipe in `COMPONENTS.md` (HAL-20672), drawn in `runs-a-table-light.png` (HAL-20742); the maintainer's OK of the part, its name and the `text-list-title` token on HAL-22138; built on HAL-22137

The kit's `ListColumnHeader` shall render a list column's title as a heading, level 1 unless `headingLevel` is 2, in `text-list-title` (22px on a 28px line, regular weight) and cut with an ellipsis, in a `<header>` whose bar is 64px tall with 20px at its sides and no line or shadow under it. When it has a `detail`, such as "2 running", the kit shall show it beside the title in `text-body` and `fg-muted`, inside the heading and after a comma that only screen readers hear, and shall never cut it. When it has `actions`, the kit shall put them at the end of the bar, 8px apart, and never shrink them; the title shall take the room that is left. When it has a `line`, the kit shall show it under the bar in `text-body` and `fg-muted`, wrapping rather than cut. A `detail`, `actions` or `line` that is `null`, `false` or an empty string shall draw nothing. It shall take an `id` for the heading, so the list under it can point `aria-labelledby` at it.

## Examples

- Given `<ListColumnHeader title="Inbox" />`,
  when it renders,
  then it is a 64px bar with "Inbox" as an `<h1>` in `text-list-title`, 20px from the column's edge, and nothing else.
- Given `<ListColumnHeader title="Runs" detail="2 running" />`,
  when it renders,
  then "2 running" is muted beside "Runs" and the heading is read as "Runs, 2 running".
- Given a header with a **New request** button as `actions` in a column too narrow for the whole title,
  when it renders,
  then the button keeps its size at the end of the bar and the title ends in an ellipsis.
- Given `<ListColumnHeader title="Runs" line="Today: 14 runs · $1.20" />`,
  when it renders,
  then the line is muted under the bar and wraps when it doesn't fit.
- Given `<ListColumnHeader title="Inbox" headingLevel={2} id="inbox-list-title" />`,
  when it renders,
  then the heading is an `<h2>` with that id.
