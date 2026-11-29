# Decision: the agent host may use esbuild at build time

- Approval: HAL-21488 (Liam approved esbuild, not vite, for `@halonicjs/app-agent-host`'s `scripts/build.ts` only, 29 Nov)
- Kind: internal

## What changes

`tooling/check/dependencies.json`: esbuild's entry adds `@halonicjs/app-agent-host` to `allowedIn`
and `apps` to `layers`, and its reason gains one sentence naming HAL-21483.

## Why

HAL-21483 (load time, option B) bundles the agent host and our packages into one file at build
time, so a launch loads one module instead of nearly two thousand `.ts` files. esbuild is already in
the catalog and the lockfile, and it already builds the integration runner's `dist/runner.mjs` for
the same payload, so no new package comes in. The code that uses it follows in the pull request
stacked on this one: CI runs the policy rules from the base's copy of the list, so the entry has to
land first.

## Tests

No test was skipped or weakened. Only the list changes.

## Covers

- tooling/check/
