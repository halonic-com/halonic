# Decision: `@halonicjs/app` has one entry point; its last sub-entries leave `extraExports`

- Task: HAL-21554 (plan row 1a on HAL-21548, PR 2 of 2; Liam approved the interface change on HAL-21554)
- Approval: it changes only `extraExports` in `tooling/check/policy.json`, so Liam signs, after Mateo's check on the review task
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:7QgvcUmbHG0PjnrVfne/8EHmTwBSJlecSgcB9HAa7lltQTJZnntHS8fEcddTG60Z3cSjQd/B5ksQjmiTXld2AA==

## What changes

`@halonicjs/app`'s last seven sub-entries (`./failed-call`, `./model-choice`,
`./model-choice-service`, `./outside-run`, `./routines`, `./run-failure`, `./saved-local-only`)
fold into `src/index.ts` as explicit named exports, and every caller imports `@halonicjs/app`.
Its `exports` holds only `"."`, so `tooling/check/policy.json` drops `@halonicjs/app` from
`extraExports`. Nothing else in the guard changes, and nothing changes what a run may do.

The run log's `FailedCall` (from the old `./failed-call`) is renamed `RunFailedCall`, because the
root already exports the request log's `FailedCall`, a different type.

## Tests

No test is weakened or deleted. Six tests that imported the `./failed-call` and `./run-failure`
barrels now import `./index.ts`, with the same cases.

## Covers

- tooling/check/policy.json
