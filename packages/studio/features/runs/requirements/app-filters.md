# runs.app-filters

- Status: active
- Since: unreleased
- Source: HAL-21418; flow check gap 5 (HAL-21406, `flow-check`); design D2 on HAL-21412 (`runs-filters`), option A; Noah's frames and values on HAL-21424 (`frames`), built as drawn by Sofia's decision on HAL-21418; the words "Search runs", "Everywhere", "Runs in" and "12 of 240 runs" are design's picks, with the board on HAL-21429

Where the Runs page shows the Runs app's list (`runs.app-sources`), the list column shall show, under the summary line, a head that holds a text filter that says "Search runs" and, in one wrapping row under it, status chips named "Show", one choice, "All", "Needs you", "Failed" and "Running", with the number of runs on Needs you and Running while there are any, over the runs the text and place filters let through, and, while the runs run in more than one place, a "Runs in" picker chip that says "Everywhere" or the picked place and lists "Everywhere", then the workspace's hubs, then the connected teams. While the list scrolls, the text filter shall stay at the top of the column, and the chips under it too while the column is at least 304px wide. Once rows pass under the part that stays, a hairline shall show under it. The head shall have no Test runs chip, as the list leaves test runs out. The text filter shall match what ran, the run's line, the task it ran on and the run's short id, in any case, and pressing Esc in it shall clear it. Needs you shall show the runs that need the person, Failed every failed run, whether opened or not, and Running the running and queued runs, each under the day it started instead of the groups; the text filter and the place chip shall keep each run in the group it has with no filter, and drop the runs they don't match and the groups left empty. The filters shall apply to the list column and the runs table (`runs.runs-table`) alike, and stay while runs open and close. While a filter is on, the table's header shall say how many of the runs show, such as "12 of 240 runs", with a **Clear filters** button. When the filters match no run, the list column shall say "No runs match these filters." with **Clear filters**, and the table the same line under its header, or, for a status chip with no runs of its kind at all, its own line: "Nothing is waiting for you.", "No failed runs." or "Nothing is running.". When the person presses **Clear filters**, every filter shall turn off and the focus shall move to the text filter. When a filter changes, the page shall read, once the changes pause, how many runs show through the shell's `announceState` under the key `runs-filter`, or the line that stands in for them. While the sources are still answering, the head shall show; when every source has answered with no run at all, it shall not show.

## Examples

- Given a run of Support reply and a run of Nightly report,
  when the person types "support" in "Search runs",
  then the list column and the table show only Support reply's run, the table's header says "1 of 2 runs" with **Clear filters**, and the screen reader hears "1 run.".
- Given a failed run whose line says "Fetch", and a later run of the same workflow that succeeded,
  when the person types "fetch",
  then the failed run stays under its day, not under Failed.
- Given a failed run the person has opened, which has left Failed for its day,
  when the person picks Failed,
  then the run shows under its day.
- Given runs in the hub "acme" and the team "Paperclip · Acme",
  when the person picks "Paperclip · Acme" from "Runs in",
  then only the team's runs show.
- Given runs of only one place,
  when the Runs page is shown,
  then there is no "Runs in" chip.
- Given text that matches no run,
  when the person presses **Clear filters**,
  then every run shows again and the focus is in the text filter.
- Given no failed run,
  when the person picks Failed,
  then the list says "No failed runs.".
- Given every source has answered with no run at all,
  when the Runs page is shown,
  then no filters show.
