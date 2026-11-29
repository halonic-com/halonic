# open-timings.summary

- Status: active
- Since: unreleased
- Source: HAL-19600, from the HAL-19531 plan; HAL-21482

When it is given the text of Studio's `shell.log`, the summary shall read the lines from the source `timings` (`studio.src-tauri.open-timings`) and write a Markdown table with one row per step and its milliseconds: `start` for the agent host's whole start, `start: <step>` for each of its steps when there is more than one, `agent host: payload check` (followed by `(digests)` or `(unpacked)`, when the line names it) and `agent host: module load` from the first line the host writes on its stderr (`agent-host.start-timing`), which the shell keeps under the source `agent host`, the same two rows with `engine:` from the first engine's line under the source `engine`, `ready` for when the start was ready after the page loaded, `engine` for how long the first window's engine took to answer, and `open` for the page's load to that answer. A later start or a later window's engine shall not replace the first. The summary shall flag the open, and fail, when it took longer than the budget, 10 s unless it is given another, when the engine was refused, or when no engine answered at all. Apart from those two lines, a line from another source shall not count, and the summary shall never copy a line's text beyond the step names and milliseconds.

## Examples

- Given a log whose `timings` lines say the host started beside the shell in 4000 ms, the start was ready 9001 ms after the page loaded, and a window's engine answered in 3250 ms, asked 1200 ms after the page loaded,
  when the summary reads it,
  then the table has the rows `start` 4000, `ready` 9001, `engine` 3250 and `open` 4450, and nothing is flagged.
- Given an engine that answered in 9500 ms, asked 1000 ms after the page loaded,
  when the summary reads it,
  then the open of 10500 ms is flagged as over the 10 s budget.
- Given an engine refused as `engine_failed`,
  when the summary reads it,
  then the open is flagged as refused.
- Given a log with no engine line,
  when the summary reads it,
  then it says no window's engine answered, and the open is flagged.
- Given a log whose `agent host` line says payload check 1900 ms (digests) and module load 300 ms, and whose first `engine` line says 1800 ms (digests) and 250 ms,
  when the summary reads it,
  then the table has the rows `agent host: payload check (digests)` 1900, `agent host: module load` 300, `engine: payload check (digests)` 1800 and `engine: module load` 250 after the start.
