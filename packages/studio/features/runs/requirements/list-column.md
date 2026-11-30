# runs.list-column

- Status: active
- Since: unreleased
- Source: HAL-20729 (P5 of the HAL-20617 build plan, the two-column layout in the `team-handover` document); HAL-20673 rail flows, lines 31 to 35, revision 2; HAL-20989 (the runs table in place of "No run open", board pick on HAL-20742); HAL-21158 (the window's list column, decided on HAL-21156) and Liam's pick of option A on HAL-21626 (the same layout without an agent host); HAL-21875 (the open run's close button, Noah's design check HAL-21867)

The Runs page shall show the Runs app's list (`runs.app-list`) of the runs `runs.app-sources` names, or of the open workspace's own runs where the app reads no others, such as without an agent host or in a served Studio, in a list column, and beside it, past a 1px line, a content pane. From a window 900px wide, the list shall be in the window's list column (`shell.rail-frame`), the only list column the window shows, and the page shall be the content pane alone; while the sidebar shows another view, such as Files, the page shall draw the list column itself, the kit's size. The window shall keep the open run for the tab, so the run is still open when the tab comes back to Runs, and the page shall name it to the shell (`shell.page-item`). The sidebar's Runs shall have a dot, read "1 running", while a run of the open workspace is running. When the person clicks a row or presses Enter on it, the content pane shall show that run's page, the row shall become the list's current row, and the run shall count as opened (`runs.run-groups`). When the person Ctrl-clicks, Cmd-clicks or middle-clicks a row, the Studio shall open the run's page in a new tab, count the run as opened, and leave the content pane as it is. The rows of an agent's run, which has no page yet, shall open nothing, though a click shall still count it as opened. While no run is open, the content pane shall show every run in a table (`runs.runs-table`). When the run page in the content pane opens another run without asking for a step, such as a run started again, the content pane shall show that run. When the run page in the content pane leads to Runs, such as **Go to Runs** on a run that left the workspace, the content pane shall close the run. While the content pane shows a run beside the list, loaded or not, such as while its page loads it or says it couldn't load it, the run's header shall end with a close button that screen readers hear as "Close the run", and when the person presses it, the content pane shall close the run. While the Studio shows one pane at a time, on a phone or in a window narrower than 900px, the page shall show the list until a run opens, then only the run, with the run's title and a **Back to Runs** button, which takes the focus when the run opens and, when pressed, goes back to the list. When the content pane closes a run, by **Back to Runs**, by the header's close button or by the run page's way to Runs, the focus shall move to the run's row while it's listed, else to the list's first row.

## Examples

- Given a window 900px wide and no run open,
  when the Runs page is shown,
  then the list is in the window's list column, with no second list column in the page, and the page shows the runs table.
- Given no agent host and a workspace run in the window's list column,
  when the person clicks its row,
  then its page shows in the content pane beside the column.
- Given a workspace's run in the list,
  when the person clicks its row,
  then its page shows in the content pane and its row is the current one.
- Given a workspace's run in the list,
  when the person Ctrl-clicks its row,
  then its page opens in a new tab and the content pane still shows the runs table.
- Given an agent's failed run under Failed,
  when the person clicks its row,
  then nothing opens and the run leaves Failed.
- Given a narrow window,
  when the person opens a run and then presses **Back to Runs**,
  then the run shows alone with the focus on **Back to Runs**, and then the list shows alone with the focus on the run's row.
- Given a window 900px wide and a run open in the content pane,
  when the person presses the run header's "Close the run",
  then the content pane shows the runs table and the focus is on the run's row.
