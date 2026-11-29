# runtime.worker-executor

- Status: active
- Since: unreleased
- Source: HAL-16012, part a2 of the plan on HAL-13210; harness steps HAL-18242 (B1b-2 of HAL-18020)

The Worker shall build its run executor with the engine's `assembleEngine`, on the Worker's run store, run-object scheduler, blobs, coordination, clock and secrets, with the run definitions and the model resolver passed in. It shall carry no run logic of its own. Where the deployment doesn't bind `RUN_CONTAINER` and a run's agent names a harness, the run shall fail with reason `harness-unavailable` and an error that names the `run-harness` effect, before any model or program is called and with no timer left. Where it binds `RUN_CONTAINER`, the Worker shall take a harness step and run it from the run's own run object, in the run's container, with Claude Code, the Worker's placement, its bridge services and container profiles. Before the program starts, it shall write the agent's instruction files from the deployed snapshot into the container's instructions folder; the container's working folder shall start with the agent's working folder from the snapshot, as `runtime.worker-work-files` copies it. Before a step starts, its sandbox shall ask the run's container object whether the deployment gives it a container, and when it doesn't, the step shall fail without the container being started. The Worker's executor shall offer no proposal folders and no connector calls, so a `call-tool` effect fails the run.

Rationale: a run on Cloudflare must take the same steps as one on a laptop, and what the Worker can't host must be refused with a reason, never left to an undefined part. A harness step runs where its bridge lives, the run object, and in the run's own container, which holds nothing of anyone else's; the working folder starts with the agent's own working folder from the snapshot, and nothing from its hub, so the agent finds what it would find on a laptop (HAL-18240).

## Examples

- Given the `acme` hub's `reply` workflow with a plain `writer` agent and a scripted model, when the Worker's executor starts it, then `run.started` lands in the run store and the run object gets a timer; when that timer is delivered, the model's answer lands and the run ends with `run.completed`.
- Given the same workflow with `writer` in `claude-code` on a deployment without `RUN_CONTAINER`, when the Worker's executor starts it, then the run fails with `harness-unavailable`, its error names `run-harness`, and the model is never called.
- Given the same workflow on a deployment that binds `RUN_CONTAINER`, when the API's engine starts it, then the run keeps running with a timer for its run object, and no model is called.
- Given the run object's step and a container object whose deployment gives it no container, when the timer is delivered, then the run fails and the container object is never asked to start.
- Given `writer` with `AGENTS.md` "Be brief." and the skill `tone`, when its step starts in the container, then `/halonic/temp/instructions/AGENTS.md` and `/halonic/temp/instructions/skills/tone/SKILL.md` are written before Claude Code's own settings.
