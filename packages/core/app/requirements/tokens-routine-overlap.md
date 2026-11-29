# app.tokens-routine-overlap

- Status: active
- Since: unreleased
- Source: HAL-21509 (review of HAL-21428): two overlapping ticks on one host check and report once

When `TokensRoutine` ticks while its previous tick hasn't finished, the routine shall do nothing on that tick, so one host never reads `tokens.yaml` or reports twice for overlapping ticks.

## Examples

- Given a reporter that is still busy with the day's report,
  when the routine ticks again,
  then that tick does nothing and the day is reported once.
