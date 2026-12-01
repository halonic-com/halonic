# action-steppers.expect-stop

- Status: active
- Since: unreleased
- Source: HAL-20233, a follow-up from the security review of #6708 on HAL-20229; architecture note on HAL-17491, sections 2.3 and 6.2; requirement `action-steppers.expect-check`; decision on HAL-22456 (option 2), task HAL-22462; task HAL-22481

When a request's `check` step has succeeded, what it kept differs from the request's `expect` and a step is still to do, the stepper shall send none of the later steps, end the request as failed with the next step failed as `state-changed`, and show "This changed since the request: …" with each changed value's requested and current values shown apart from that sentence. Once a `check` step has succeeded, each step's line shall show the definition's preview with the values the check kept.

When the answer to the requester lists a step as failed with `state-changed`, whichever gate stopped the request, the answer shall hold no kept field's value and none of a service's own words, of any step: each step lists only its number, its outcome, its status, its failure and whether the user did it by hand. An answer that lists no such step shall stay as it was.

When a `check` step has succeeded, what it kept differs from the request's `expect` and no step is still to do, the stepper shall not stop the request: it shall end it as succeeded, and the answer shall list each step with what it kept.

## Examples

- Given a request to set 2 required reviews on `main` of `acme/app` that expects 2,
  when **Run all** runs and the check reads 1,
  then only the `GET` is sent, never the `PATCH`, and the stepper shows `This changed since the request: "required_approving_review_count".`
- Given the same request expecting 1,
  when the check reads 1,
  then both steps are sent.
- Given a request that expects `branch` to be `main`,
  when the check reads no `branch` at all,
  then the stepper shows `branch` with "Today: nothing found".
- Given the check read 1 required review,
  when the request shows,
  then step 2's line reads "Required reviews on `main` today: 1. After: 2."
- Given the request that expects 2 required reviews, whose check read 1,
  when the stepper answers the requester,
  then the answer lists step 1 as succeeded with status 200 and step 2 as failed with `state-changed`, and holds no `required_approving_review_count`.
- Given a request to let `production` of `acme/app` deploy from protected branches only that expects `deployment_branch_policy.protected_branches` to be false,
  when the first check reads false, the user saves the rules on GitHub's page and the last check reads true,
  then the request ends as succeeded, and the answer lists all three steps as succeeded with what the two checks kept.
- Given the same request,
  when the first check reads true,
  then the page isn't opened, and the answer lists step 2 as failed with `state-changed`.
