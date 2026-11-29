# Decision: the acme example gains `tokens.yaml`, so the `init --example` golden lists it

- Task: HAL-17826
- Approval: pending, asked of Liam on HAL-17826.
- Kind: internal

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
