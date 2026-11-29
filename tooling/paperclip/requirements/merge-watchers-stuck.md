# paperclip.merge-watchers-stuck

- Status: active
- Since: unreleased
- Source: HAL-18281, from Chief on HAL-17912 (live changes of 24–25 Nov, item 4) and the Improvements session's added scope of 25 Nov: the project watchers (watch.py) report stuck and runaway tasks, and the plugin's PR watcher takes that over so watch.py can drop it

When a `pr-watch` pass runs, the plugin shall report, once per idle stretch, each task in `in_progress` with no working run whose last run, comment or status change (the later of Paperclip's last activity and its newest 3 comments) is at least `stuckHours` hours (default 6) before the pass, unless it has an open pull request in the pass's snapshot, a task in its `blocked by` that isn't done or cancelled, or a project repository the snapshot lists as unread. A run, comment or status change starts a new stretch. It shall also report, once per 24 hours, each task on which the passes saw more than `runawayRunsPerDay` distinct working runs (default 32, above the 25–30 runs a builder on a 15-minute heartbeat does) in the last 24 hours. Both reports go as a comment on the task in the `improvementsTask` setting, waking its holder, and carry identifiers, times and counts, never task or comment text. Both thresholds are settings. It shall send no GitHub request for them, and only log what it would write while `mergeWatchersDryRun` is on or `improvementsTask` is not set.

## Examples

- Given a task in progress idle for 6 h 1 min and one idle for 5 h 59 min,
  when a pass runs, and again 5 minutes later,
  then the first is reported once, and the second isn't.
- Given tasks idle 7 hours with an open pull request, with an unfinished blocker, or in a project whose repository wasn't read,
  then none is reported; one blocked only by a done task is.
- Given a run on a task every 15 minutes,
  when the passes have seen 30 of them in a day,
  then nothing is reported; at 33 it is reported once.
- Given `stuckHours` 2 and `runawayRunsPerDay` 10,
  then a task idle 2 h 1 min is reported, and a task with 11 runs in a day is.
