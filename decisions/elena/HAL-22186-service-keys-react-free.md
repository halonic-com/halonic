# Decision: renderer-free also checks a feature's service-keys.ts import chain

- Task: HAL-22186
- Approval: Liam reviews and signs this note on the review task for the pull request
- Kind: internal

## What changes

The `renderer-free` rule in `tooling/check` gains a walk from each Studio feature's
`src/service-keys.ts` through its relative imports. It fails, with a fix hint, when the chain
loads React, a `.tsx` file or the feature's own `src/api.ts`. The exceptions list can't excuse it.
`import type`, `export type … from` and a lazy `import()` don't count, because none of them load
anything when the keys load. To tell them apart, `ImportReference` in
`tooling/check/src/lib/source-files.ts` gains a `loadsWithFile` flag. Two existing expectations in
`source-files.test.ts` add that flag; no assertion is removed or loosened.

## Why

Features export `./service-keys` so `feature.ts` and other features can read their keys without
loading React (#7309). Nothing enforced that until now. The guard only gets stricter: no existing
rule, exception or test is weakened.

## Tests

New requirement `check.service-keys-react-free` with four `acme` tests in
`tooling/check/src/test/service-keys.test.ts` (three fail the check, one passes). `pnpm check`
reports no renderer-free error on current `main`.

## Covers

- tooling/check/
