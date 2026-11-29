# Decision: a new core package, `@halonicjs/kernel-base`, and its `coreOrder` entry

- Task: HAL-21554 (plan row 1a on HAL-21548; Liam chose this route on HAL-21554 and approved the interface change there)
- Approval: it changes `tooling/check/policy.json`, a trust root, so both guardians sign: Liam, then Julian
- Kind: user-visible

## What changes

A new core package, `@halonicjs/kernel-base`. `tooling/check/policy.json` lists it in
`coreOrder` right before `@halonicjs/app`, which will import it. CI runs the policy rules from the
base commit's copy, so in this step the package depends on no core package and holds only the
list of entry points it may import once the engine's yaml-free part of `@halonicjs/app` moves in
(#7125, rebased onto this). Nothing else in the guard changes, and nothing changes what a run may do.

## Tests

No test is weakened. The package's first test checks the import list.

## Covers

- tooling/check/
