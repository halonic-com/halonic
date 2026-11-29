# runtime.run-container-spend

- Status: active
- Since: unreleased
- Source: HAL-18180 (part B2 of 3b, HAL-18020); HAL-21756 (the starter as the actor); Liam's conditions on HAL-18149 and HAL-21402; builds on `runtime.run-container-object` and `engine.sandbox-plan-refusal`

Where the deployment binds `USAGE`, the run container object shall start a run's container only after the scope's `UsageObject` reserved, under the id `container:<run id>`, the container's time cap in `harnessMs` and the cap rounded up to whole seconds times `RUN_CONTAINER_COST_PER_SECOND` in `cost`. The record shall go under the bare run id, the container's name without the scope's prefix, and its principal shall have the run's scope as the scope and as the actor the member the scope's run list names as the run's starter, or the scope's own id when the row names nobody; a container whose name isn't a run under the scope's prefix shall not start.

The container object shall claim its reservation in its storage before it asks `reserve`, and shall refuse a second start once a claim or reservation is held, even one that comes while the first start's `reserve` hasn't answered, before reserving again and without changing the held one. A claim is never taken back, so a run whose reserve failed or was refused never starts, and shall refuse a deadline later than now plus the time cap.

When the reservation is refused, the harness step shall fail with a `SandboxPlanRefusedError` carrying the plan refusal's `plan.*` stop, and the container shall not start.

When `USAGE` is bound and `RUN_CONTAINER_COST_PER_SECOND` is missing, isn't a decimal, or is 0, or the run has no scope, the run's sandbox check shall fail with `not-offered`, as with no container, and no container shall start. A run container object shall refuse a plain `begin` there.

The container object shall keep the reservation in its own storage, and shall settle it once, with the real time from the start and its cost, when its container has stopped: at the run's end or at the deadline alarm, whichever comes first. A later end or alarm shall change nothing, so a run has one record. An end or alarm that throws shall settle nothing, as the container may still run; without a settle, the full cap stays the charge.

Where the deployment doesn't bind `USAGE`, a run's container shall start with no reservation, as before.

Rationale: the program in the container runs at the seller's cost; a deployment that sells it must never run one unguarded or charge 0.

## Examples

- Given acme's plan with 0.5 EUR left and a rate of 0.0002 EUR a second, when a harness step needs its 14 minutes, then the reserve of 0.168 EUR is refused, the step fails with `plan.cost`, and no container starts.
- Given `USAGE` bound and no `RUN_CONTAINER_COST_PER_SECOND`, when a harness step runs, then its sandbox check fails with `not-offered` and no container starts.
- Given a container that ran 125.4 seconds, when the run ends and two alarms follow, then the run has one record with `harnessMs` 125400 and the cost of 126 seconds.
- Given a self-deployed Worker with no `USAGE`, when a harness step runs, then its container starts and nothing is reserved.
- Given an organisation `o/acme` where `eu_bob` is at their share and `eu_ann` is not, when each starts a run with a harness step, then `eu_bob`'s reserve is refused with `plan.member.cost` and no container starts, and `eu_ann`'s container starts, reserved for `eu_ann`.
