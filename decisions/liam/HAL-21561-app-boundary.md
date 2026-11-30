# Decision: the app boundary's spec file and its v1 released copy

- Task: HAL-21561
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21548 (the board asked for a versioned, plain-data boundary; plan row 1b names the spec file and a released copy under the `api-specs` check)
- Kind: internal
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:3wfeaF1EIcS4z0IrkacsF+TrNSPlJOp3S1ZVbTfTy2/IW5eOTtjY/trKxUzHNI+RndvCCYZrlhho6vBccSs7Aw==

## What changes

- New spec file `packages/core/app/spec/app.schema.json` (`$id` `https://halonic.com/spec/app/v1.schema.json`):
  the JSON Schema of the app boundary's messages (command message and reply, event envelope,
  list range, page and change). It is generated from the `@halonicjs/schema-kit` schemas in
  `boundary-schema.ts`, and `boundary-spec.test.ts` fails when the committed file differs.
- New released copy `packages/core/app/spec/released/0.1.1/app.schema.json`, equal to the spec
  file. It is the v1 baseline that `pnpm check api-specs` compares with, so a breaking change
  without `v2` fails. It sits under `0.1.1`, the current app version; the boundary was not part
  of the 0.1.1 release, and `pnpm version:sync` writes the next copy only when the spec changes.

## Why

The board asked that the boundary's changes be visible (HAL-21548, item 3). The `api-specs`
check compares a spec only with its newest released copy, so the copy must exist from the start.

No test was weakened or removed, and no requirement changed.

## Covers

- packages/core/app/spec/app.schema.json
- packages/core/app/spec/released/0.1.1/app.schema.json
