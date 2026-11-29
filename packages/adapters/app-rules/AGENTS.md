# @halonicjs/adapter-app-rules

Owner: mateo · Layer: adapters · Read the root `AGENTS.md` first; this file adds local rules.

## Scope

The app's trust and answer rules (halonic-app-rules) built to WebAssembly: plain data in, plain data out.

This package may change only through tasks that name it. Its public API is `src/index.ts`;
everything else is internal.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm exec turbo run test --filter=@halonicjs/adapter-app-rules -- --maxWorkers=2` | runs this package's tests (and the codegen they need) |
| `pnpm exec turbo run lint --filter=...[origin/main] --concurrency=2` | lints the packages your change touches and the ones that depend on them |
| `pnpm exec turbo run test --filter=...[origin/main] --concurrency=2 -- --maxWorkers=2` | tests the packages your change touches and the ones that depend on them |
| `pnpm exec turbo run typecheck --concurrency=2` | typechecks all packages (HAL-2950); unchanged ones come from Turbo's cache |

Don't run `pnpm verify` by default: CI runs the full suite (HAL-2418).

## Local rules

- This is security code: the agent host's trust verdicts come from it, so every change gets Julian's
  review (HAL-21548, HAL-21575).
- `src/app-rules.wasm` is built from `apps/studio/src-tauri/crates/app-rules` and never edited by
  hand. To change it, change the crate and commit the `app-rules-wasm` artifact CI builds from it.
- The rules live in the crate, never here: this package only moves JSON in and out of the module.
  A new rule gets its cases in the crate's `tests/vectors.json`, which both builds run.
- Never pass the module a pointer, and make every view of its memory after the call that gives
  the pointer: a call may grow the memory.
