# engine.sandbox-plan-refusal

- Status: active
- Since: unreleased
- Source: HAL-18180 (the run container's spend guard), approved on HAL-21402; builds on `engine.plan-stops` and `engine.run-harness-failures`

When a sandbox's `open` throws a `SandboxPlanRefusedError`, the engine shall pass that error on unchanged, so the harness step fails with the plan stop's `limit_reached` cause and its `plan.*` code, and shall not log `sandbox.opened`. The engine shall know the error by a brand that every copy of the engine shares, not by its class alone. Any other error from `open` shall still fail the step with `sandbox-start-failed`.

## Examples

- Given a sandbox whose `open` throws a `SandboxPlanRefusedError` for `plan.cost`,
  when a harness step runs in it,
  then the step fails with that error and the cause `plan.cost`, and no `sandbox.opened` is logged.
- Given a sandbox whose `open` throws an error from another copy of the engine with the same brand,
  when a harness step runs in it,
  then the step fails with that error unchanged.
- Given a sandbox whose `open` throws any other error,
  when a harness step runs in it,
  then the step fails with `sandbox-start-failed`.
