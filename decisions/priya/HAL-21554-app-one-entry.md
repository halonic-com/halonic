# Decision: the engine's yaml-free part of `@halonicjs/app` moves to the core package `@halonicjs/kernel-base`

- Task: HAL-21554 (plan row 1a on HAL-21548, PR 1 of 2; Liam chose this route on HAL-21554 and approved the interface change there)
- Approval: it changes `extraExports` in `tooling/check/policy.json`, so Liam signs, after Mateo's check on the review task. The `coreOrder` entry landed first in #7132, signed by both guardians
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:WGT9gPXG7tcU3+g9ouZi0PDzPmEUxNJO0fD16Dai+Q+jcjSF/1AIshdCMDV3uQq1/3Y7zH3m2k06lkhpKN7dAQ==

## What changes

`@halonicjs/app` is to have one entry point (the board's item 2 on HAL-21548). The engine may not
import `@halonicjs/app`'s root by value (requirement `engine.yaml-free-graph`), so the files the
engine uses move to the core package `@halonicjs/kernel-base` (added empty in #7132):
the model text fence, reading and approving listed tools, spend, and connector factories, with
what they import. It imports only `events`, `ports`, `std`, `format/agent`, `format/connector`
and `workspace/trust-url`, as the four sub-entries it replaces did.

`tooling/check/policy.json`:

- `extraExports` drops `@halonicjs/app`'s `./connector-factories`, `./listed-tools`,
  `./model-text` and `./spend`; the package no longer exports them. The engine imports
  `@halonicjs/kernel-base` instead, and everything above it imports `@halonicjs/app`, which
  re-exports every name.

Nothing else in the guard changes, and nothing changes what a run may do: the code moves
unchanged.

## Tests

No test is weakened or deleted. The moved files' tests move with them, unchanged except for
paths: 16 test files, `listed-tool-approval-attacks.test.ts` among them, and the attacks test's two helpers. The four entry
tests stay in `@halonicjs/app` and now check `@halonicjs/kernel-base`'s entry point: that it
reaches no `yaml`, no package root and no `workspace` past `./trust-url`, and that each value is
the app root's own. The engine's `value-imports.spec.ts` check passes unchanged.

`@halonicjs/kernel-base`'s import-list test now also checks that its source imports only the
packages on that list.

The guard doesn't follow renames, so it counts each moved test file as deleted. Covers lists
them by their old paths; each one moved unchanged to `packages/core/kernel-base/src/`.

## Covers

- tooling/check/policy.json
- packages/core/app/src/approve-listed-tools.test.ts
- packages/core/app/src/connector-factories.test.ts
- packages/core/app/src/connector-tool-check.test.ts
- packages/core/app/src/knowledge-for-model.test.ts
- packages/core/app/src/listed-tool-approval-attacks.test.ts
- packages/core/app/src/listed-tool-change-label.test.ts
- packages/core/app/src/listed-tool-fingerprint.test.ts
- packages/core/app/src/listed-tool-review.test.ts
- packages/core/app/src/listed-tool.test.ts
- packages/core/app/src/month-spend.test.ts
- packages/core/app/src/routine-ids.test.ts
- packages/core/app/src/tool-call-check.test.ts
- packages/core/app/src/tool-for-model.test.ts
- packages/core/app/src/tool-listing.test.ts
- packages/core/app/src/tree-cost.test.ts
- packages/core/app/src/untrusted-fence.test.ts
