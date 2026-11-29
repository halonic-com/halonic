# action-steppers.changed-check-gate

- Status: active
- Since: unreleased
- Source: HAL-20325, a follow-up from the security review of #6723 on HAL-20258; requirements `action-steppers.changed-after-start-run` and `action-steppers.by-hand`

While a `check` step that names a `changedAfterStart` field doesn't count as done (its last run isn't a read that succeeded, the user marked it done by hand, or its judgement fails), the stepper shall send or open no step after it and shall say why with the check's own message, or "Run the check before this step first." when its last run isn't a read that succeeded; a request opened again shall refuse the same way, from its record alone. The stepper shall offer no **Do it by hand** on such a check, and so no **Mark done by hand**, since only Halonic's own read on the service can finish it.

## Examples

- Given `github.set-actions-secret@1` for `DEPLOY_TOKEN` on `acme/app`, ready to run,
  when the request shows,
  then step 1 has **Do it by hand** with **Mark done by hand**, and the check has neither, also once it has failed.
- Given an invented `acme.guided-check-call@1` (a guided step, a check that names `updated_at`, then a call), whose page opened at `2026-11-27T09:00:00Z`,
  when the user runs the call before the check,
  then nothing is sent and the stepper says "Run the check before this step first."
- Given the same request, whose check kept an `updated_at` of `2026-11-26T18:30:05Z`,
  when the user runs the call,
  then the call isn't sent and the stepper says "It hasn't changed since this stepper opened."
- Given the same request, whose check then keeps an `updated_at` of `2026-11-27T09:03:41Z`,
  when the user runs the call,
  then the call is sent and the request ends succeeded.
- Given an invented `acme.guided-check-page@1` (a guided step, the same check, then a second guided step), whose check kept an `updated_at` of `2026-11-26T18:30:05Z`,
  when the user presses **Open the page** in the second guided step's **Do it by hand**,
  then only the first page has opened and the stepper says "It hasn't changed since this stepper opened."; once the check keeps `2026-11-27T09:03:41Z`, the page opens.
- Given `acme.guided-check-call@1` again, whose check was marked done by hand or recorded as skipped,
  when the user runs the call,
  then nothing is sent.
