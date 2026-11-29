# agent-host.team-run-steps-route

- Status: active
- Since: unreleased
- Source: HAL-18567 (commands and thinking, designed on HAL-18568 rev 1 and accepted by the board on 25 Nov; Julian's conditions on HAL-18569); Liam's plan review on HAL-18567; `paperclip-client.run-steps`, `ports.team-run-steps`, `agent-host.team-activity-routes`

The agent host shall serve one run's steps with `POST /v1/messaging/run-steps`, taking a workspace, a source ID, a run ID and an optional limit from 1 to 200, read through the team hub from the connected connection that knows the run, and answer `{ steps }` with that source's `TeamRunSteps`, or `null` when no connection knows the run. The host shall refuse any other field, keep no steps in a file, and pass on only what the source's run-step reader gives, never a command's output. When every provider fails the read, the host shall answer 502 `messaging_failed` with no detail and log the failure.

## Examples

- Given a connected Paperclip whose run of Ada's ran `pnpm test` and printed output,
  when Studio reads that run's steps,
  then it gets the command `pnpm test` and no output, and no file in the profile folder holds the command.
- Given a run in another company,
  when Studio reads its steps,
  then the host answers `{ steps: null }`.
- Given a body with a field `log`,
  when Studio reads the steps,
  then the host answers 400 and asks nobody.
- Given a Paperclip that can't be reached,
  when Studio reads a run's steps,
  then the host answers 502 `messaging_failed` and its log names the route.
