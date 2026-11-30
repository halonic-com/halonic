# paperclip.merge-control-levers

- Status: active
- Since: unreleased
- Source: HAL-21818; the board's scope note on HAL-17912, item 5; the merge-time report on HAL-17891

When the backtest is asked for CI time levers, the plugin's simulator shall, for each lever named (fail fast on PRs, reuse of the merge base's test results, Live cloud off the merge gate, known-flake reruns, jump limits), rewrite the recorded pull requests as if that lever alone had been on, and print the headline numbers and the stage table with the lever on next to the baseline, with the new heads after ready and the number the lever assumes; it shall reject a lever name it doesn't know before it reads anything.

## Examples

- Given a pull request whose red run the unsigned decision note failed after 14 minutes and that pushed its next head 25 minutes after that run started,
  when the fail-fast lever is on,
  then that run ends 2 minutes after it started and the next head comes 12 minutes earlier.
- Given a pull request whose run failed only in a job no cause names and that was force-pushed afterwards,
  when the known-flake reruns lever is on,
  then that round is gone: the pull request has one head fewer and no `force-push-after-red` change.
- Given the lever name `fail-slow`,
  when the backtest is asked for it,
  then it stops with the list of the levers it knows.
