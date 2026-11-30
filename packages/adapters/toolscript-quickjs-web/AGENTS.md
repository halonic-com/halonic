# @halonicjs/adapter-toolscript-quickjs-web

Owner: mateo · Layer: adapters · Read the root `AGENTS.md` first; this file adds local rules.

## Scope

Runs each ToolScript in the QuickJS isolate inside a dedicated Web Worker of its own, terminated at its CPU limit. Like the Node worker, it takes no host functions (rule steps only). It is security code: Liam reviews every change and Julian signs.

This package may change only through tasks that name it. Its public API is `src/index.ts`;
everything else is internal.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm exec turbo run test --filter=@halonicjs/adapter-toolscript-quickjs-web -- --maxWorkers=2` | runs this package's tests (and the codegen they need) |
| `pnpm exec turbo run lint --filter=...[origin/main] --concurrency=2` | lints the packages your change touches and the ones that depend on them |
| `pnpm exec turbo run test --filter=...[origin/main] --concurrency=2 -- --maxWorkers=2` | tests the packages your change touches and the ones that depend on them |
| `pnpm exec turbo run typecheck --concurrency=2` | typechecks all packages (HAL-2950); unchanged ones come from Turbo's cache |

Don't run `pnpm verify` by default: CI runs the full suite (HAL-2418).

## Local rules

- `pnpm test:browser` runs `e2e/worker-csp.spec.ts` in Chromium. Only CI runs it, in the `toolscript-web` job, which installs the browser; never on the shared runner, and never from `test`.
- The worker's policy is `toolScriptWorkerCsp`. Loosening it is a security change: it needs its own requirement change and Julian's signature.
