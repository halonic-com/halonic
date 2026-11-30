# action-steppers.kept-check-rules

- Status: active
- Since: unreleased
- Source: stream HAL-17488 (user-only action steppers); the maintainer's plan approval on HAL-21193 (30 Nov), points 2 and 4; task HAL-21193

When `checkStepGate` decides whether a step may run, and a `check` step before it has a `requires` rule with `equalsKept`, the gate shall stop the stepper with the rule's own reason unless the value the check kept equals the field the named earlier step kept, and shall stop it the same way when that step kept nothing. When a `check` step before it has a list `pick` and kept no value for the pick's field, the gate shall stop the stepper with the cause `not-picked` and the pick's own reason, before it reads any `requires` rule.

## Examples

- Given a check that kept `account.id` `42`, a rule that it equals step 1's `owner.id`, and step 1 kept `owner.id` `42`,
  when the gate decides on the next step,
  then the step may run; with step 1's `owner.id` `7`, or with step 1 not run, the stepper stops with the rule's reason.
- Given a check with a pick whose installation wasn't on the first page, so it kept nothing,
  when the gate decides on the next step,
  then the stepper stops with `not-picked` and the pick's reason.
