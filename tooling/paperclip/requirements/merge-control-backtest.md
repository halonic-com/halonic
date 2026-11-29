# paperclip.merge-control-backtest

- Status: active
- Since: unreleased
- Source: HAL-17910; the merge-time report on HAL-17891

When the backtest reads the pull requests merged in a range of days, the plugin's simulator shall report the merge-time report's measurements: the stages from ready to merged (ready → last push, last push → CI green, green → final approval, approved and green → queued, queued → merged), the CI runs and heads per pull request, the share merged on their first head and queued once, the share with a red PR CI run and the share of red runs that an unsigned decision note fails, the cause of each new head after ready (a queue removal by reason, a rebase or commit after approval, a change request, a red run by its kind, a commit while CI ran) and the merge-queue re-entries; it shall classify a red run by its failed jobs' error annotations; and the recorder shall keep, for each recorded pass, the head each signed approval names, without its text.

## Examples

- Given a red run whose requirement guard annotation says the note has no signature line,
  when the run is classified,
  then its only kind is `unsigned-note`.
- Given a pull request force-pushed after its head was approved, and later removed from the queue for a merge conflict and pushed again,
  when its new heads are classified,
  then the first is `rebase-after-approval` and the second `queue-conflict`.
- Given a pull request ready at 10:00, pushed last at 10:20, green at 10:35, approved at 10:40, queued at 10:45 and merged at 10:55,
  when it is measured,
  then its stages are 20, 15, 5, 5 and 10 minutes and add up to its 55 minutes from ready to merged.
- Given a pass in which Julian's comment approves head `abc1234` and says more,
  when the pass is recorded,
  then the record keeps pull request, time and `abc1234`, and none of the comment's words.
