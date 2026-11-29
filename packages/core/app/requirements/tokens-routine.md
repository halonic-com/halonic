# app.tokens-routine

- Status: active
- Since: unreleased
- Source: HAL-21428 (scope of HAL-3191, plan OK'd on HAL-21499): the tokens check runs once a day and reports tokens due for a notice or a review

On a tick, `TokensRoutine` shall take the day as the UTC date of its `Clock`. If `Coordination` doesn't hold that day as the workspace's last checked day, it shall read `tokens.yaml` at the workspace root and report each token due for a notice (30 days) or a review (7 days), passed dates included, the soonest first, or report the file's problem when it is refused. It shall report nothing when the file is missing or no token is due. Only after the read and the report succeed shall it keep the day in `Coordination`, so a later tick that day, on any host or after a restart, does nothing, and a tick after a failure tries again.

## Examples

- Given a token whose review is on 2026-12-03,
  when the routine ticks at 2026-11-29T08:00Z,
  then it reports that token as a review due in 4 days.
- Given the day was checked at 08:00Z on one host,
  when another host sharing the `Coordination` ticks at 23:59Z and then 00:01Z,
  then only the 00:01Z tick reads the file.
- Given a reporter that throws,
  when the routine ticks twice,
  then the second tick reports again.
