# action-steppers.prefixed-field-request

- Status: draft
- Since: unreleased
- Source: plan approved by the maintainer on HAL-21183 (29 Nov); task HAL-21183 (approvals stream HAL-17488); builds on the package's `action-steppers.prefixed-body-field`

Where a `call` step has a `prefixed-parameter` body field, the stepper shall send the field's prefix followed by the value of the field's parameter under the field's name, and "Show the request" shall show the same body; when the request has no value for that parameter, the stepper shall leave the field out, so the sender refuses the step.

## Examples

- Given an `acme/app` request to push the test tag `v1.2.3-test.1`, whose step sends `ref` as `refs/tags/` and the parameter `tag`,
  when the stepper builds the step's request,
  then its body holds `ref: "refs/tags/v1.2.3-test.1"`.
- Given the same request without a `tag`,
  when the stepper builds the step's request,
  then its body has no `ref`.
