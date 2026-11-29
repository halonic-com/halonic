# Decision: the acme example gains `tokens.yaml`, so the `init --example` golden lists it

- Task: HAL-17826
- Approval: Liam approved on HAL-21410 as the CTO; it covers only the init example golden
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:vCqOdL2LxjiS6dPt4IqIXTPwhYYdzd3pmihFSjBZPqODHBXl+7FGYgk2UhdxVEE2QcHw+TEFipm55K3SNKE3Bw==

## What changes

`examples/acme/tokens.yaml` is new: invented token metadata (no values) that `halonic tokens check
--dir examples/acme` reads, as the task's done-when asks. `halonic init --example acme` copies every
file of the example, so the golden `apps/cli/src/commands/init/golden/example.txt` gains one line,
`"tokens.yaml"`, in the copied files' list. Nothing else in the golden changes, and no test was
weakened or skipped.

## Why

The done-when for HAL-17826 runs `tokens check` against `examples/acme`, so the example has to
hold a `tokens.yaml`, and the golden of the example's copy has to name it.

## Covers

- apps/cli/src/commands/init/golden/example.txt
