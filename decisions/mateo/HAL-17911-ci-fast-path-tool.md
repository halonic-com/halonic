# Decision: the Agent tools worker's size limit goes from 3.5 MB to 3.6 MB

- Approval: the task asks for the `ci_fast_path` tool (HAL-17911, from the board's merge-time report on HAL-17891); Liam set the limit (HAL-17772) and approves and signs this note in review
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:5e/6NxQVjVNgHgkZ64mwCqJpwJvc6eIVwDZSHZFyf4MZDqZq3yll9EYg/c0BD0KwSFkbvnDVL4nzyJgAwQjkDQ==

## What changes

- `tooling/paperclip/src/plugin/bundle.test.ts`: the worker bundle's limit goes from 3,500,000 to 3,600,000 bytes. The test's other check, core packages only from `packages/`, stays as it is.

## Why

The `ci_fast_path` tool brings the fast-path check, its snippets and the opt-in reader into the worker: about 21 KB, unminified like the rest of the bundle. `main` already sat at about 3.485 MB, so the worker now measures 3.506 MB. None of that code can move out: the tool runs the same check as the CLI. 3.6 MB leaves about 90 KB of room, the same kind of headroom the limit had when the engine joined. The limit exists to catch a library or a non-core package slipping in, which would add hundreds of KB, so 100 KB more still catches that.

## Tests

`tooling/paperclip/src/plugin/bundle.test.ts` still builds the worker as `build:plugin` does and fails above the new limit.

## Covers

- tooling/paperclip/src/plugin/bundle.test.ts
