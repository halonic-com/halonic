# paperclip.stepper-shapes

- Status: active
- Since: unreleased
- Source: HAL-17537, point 5 of the board's "steppers on demand" requirement (24 Nov 13:05 UTC); architecture note on HAL-17491, section 7.5

When the `stepper-shapes` command runs, it shall count each finished stepper request by its shape, the list of its blocks by kind and reviewed type with only the host of a `browser` block's address and no parameter value, instruction, title or reason, read from the `stepper-request` revision its `stepper-result` names and leaving out requests the board declined or let expire, and shall print every shape seen on 3 or more different tasks with how often and on which tasks; where it's given `--open-tasks <parent>`, it shall open one task per printed shape under that parent, in its project and for its holder, unless a task with that shape's title already exists.

## Examples

- Given finished requests on ACME-11, ACME-12 and ACME-14, each `step github.set-variable@1` and then a `browser` block on `console.cloud.google.com` with different values,
  when the command runs with `--from` on them,
  then it prints `3× step github.set-variable@1 → browser console.cloud.google.com (ACME-11, ACME-12, ACME-14)`.
- Given a shape seen on 2 tasks only, or twice on the same task,
  when the command runs,
  then that shape isn't printed for those 2 tasks alone.
- Given a request the board declined,
  when the command reads the board,
  then it isn't counted.
- Given a repeated shape that already has its task,
  when the command runs with `--open-tasks HAL-17488`,
  then it opens no new task and says "Opened no new task."
