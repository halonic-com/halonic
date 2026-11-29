# Decision: harness steps run in the run's container on the Worker

- Approval: Paperclip task HAL-18242 (B1b-2 of HAL-18020, design approved on HAL-18239, split approved on HAL-18274); the approver signs this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:oolWo8Hst81aAxa0xXTcrgxRkkGLUVJtuPSID5rjgscJxhGe3/h1RyuJjN+rGMkszc30QFnDXwTXScZA89gOCA==

`runtime.worker-executor` changes. It said a run whose agent names a harness always fails on the
Worker with `harness-unavailable`. That now holds only for a deployment that doesn't bind
`RUN_CONTAINER`. Where it is bound, the run's Claude Code steps run from the run's own run object,
in the run's container, with the instruction files from the deployed snapshot written in first.
The container's working folder starts empty apart from those files: hub and workspace files are
HAL-18240. A container object whose deployment gives it no container fails the step before it is
started. The existing test of the refusal keeps its assertions; the requirement's example now names
the deployment without `RUN_CONTAINER`.

`runtime.worker-bridge-services` gains two rules from the review of #6004: the workspace's parsed files
come from the deployer's snapshot's run-definitions index alone, and the bridge never reads the Worker's own secrets, even when
a provider file names one. Both only narrow what the bridge may read.

The `publish.worker-bundle` test that no build machine's absolute path reaches the script now
lets through one path only: `/halonic/home/`. The bundle now holds the run container's fixed
settings folder, `/halonic/home/.claude`, a path inside the container, not on the machine that
built it. Every other home, user, Paperclip or temp folder path still fails it, nested ones such
as `/var/home/…` or `/private/tmp/…` included.

## Covers

- runtime.worker-executor
- runtime.worker-bridge-services
- publish.worker-bundle
