# ports.team-run-steps

- Status: active
- Since: unreleased
- Source: commands and thinking in the activity panel (HAL-18568 rev 1, approved by the board on 25 Nov); Julian's conditions on HAL-18569; task HAL-18567

The `TeamStatus` port shall have an optional `runSteps(query)` read through which Studio's activity panel reads one run's steps, oldest first, with at most the newest steps up to a cap and the run's total. A step shall be a command (its text in parts, where a hidden part carries no text, and the agent's reason when given), a command the source couldn't check ("Ran a command"), another tool as a fixed label with a count, or shared thinking: never a command's output, an error text, a tool's arguments or the agent's chat replies. An answer shall say when the run's log is in a format the source can't read. Adding it shall leave `teamStatusVersion` at 1.

## Examples

- Given the `TeamRunStep` type,
  when a tool step is written,
  then it has only a label and a count, and an arguments or output field doesn't compile.
- Given a source without run steps,
  when it is typed as a `TeamStatus`,
  then it still compiles.
