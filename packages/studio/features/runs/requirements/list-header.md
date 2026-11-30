# runs.list-header

- Status: active
- Since: unreleased
- Source: Noah's design check of Runs and Inbox (HAL-21867, finding 7) and Sofia's UX check (HAL-21684, gaps X1 and R7): the two list columns had different heads; the list header recipe in `COMPONENTS.md` (HAL-20672); built on HAL-22137

The Runs app's list shall head its column with the kit's list column header (`kit.list-column-header`), the same bar as over the Inbox's list: "Runs" as its title, "N running" as its detail while runs are running, and the summary line of `runs.app-list`, with its **Costs ›** button where there is one, as the line under the bar. The header shall reach the column's edges, past the 8px the column pads its rows, so its title sits 20px from the column's edge, where the Inbox's does. The list's section shall be named by that heading.

## Examples

- Given a workspace with two runs running,
  when the Runs list shows,
  then its header is a 64px bar with "Runs" in `text-list-title` and "2 running" muted beside it, read as "Runs, 2 running", and the summary line is under the bar.
- Given no runs running,
  when the Runs list shows,
  then the header's heading reads "Runs" alone.
- Given the Runs list beside the Inbox's in the window's list column,
  when the user switches between the two places,
  then the title keeps its size and its place.
