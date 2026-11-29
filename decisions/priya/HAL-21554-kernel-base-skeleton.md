# Decision: a new core package, `@halonicjs/kernel-base`, and its `coreOrder` entry

- Task: HAL-21554 (plan row 1a on HAL-21548; Liam chose this route on HAL-21554 and approved the interface change there)
- Approval: it changes `tooling/check/policy.json`, a trust root, so both guardians sign: Liam, then Julian
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:bHhmpR3axkYV4WbuYkAuwrk3P9jSGnN3IOv4r357o5aoIa6hrz/Em2qZe3DU8W4D6OJeu3OYcYQZ7dKP4JwQBg==
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:hlaESnUrqsaCp0CF4rxrJtQtMy+lOZEb4ZKVVQBN4NrkG2SZdrjLJ8DXUzYkIfaIOpZGL4dRzIlb08JsdUH9Bw==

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
