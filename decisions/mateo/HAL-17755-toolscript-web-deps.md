# Decision: allow Playwright and esbuild in the ToolScript Web Worker adapter's browser test

- Task: HAL-17755
- Approval: Liam approved the plan on HAL-21869 and pre-approved this split-out PR on HAL-17755
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:xIrgmEvXjw0MtWyJnTmh6gtNhSM59hfIxKRZPrG9VepG28FRyVCSYXOVzqQvk/1Dyck1J07efgXkrgcL+rchCA==

## What changes

- `tooling/check/dependencies.json` allows `@playwright/test` and `esbuild` in
  `@halonicjs/adapter-toolscript-quickjs-web` (and `@playwright/test` in the `adapters` layer), for
  that package's browser test only. Both reasons say so.

No other entry, category or approval changes.

## Why

`Policy rules (base commit's copy)` reads `dependencies.json` from `main`, so the entries must land
on `main` before #7289 (the new adapter and its CI job) can pass. The browser test runs the Web
Worker isolate in Chromium under its CSP, and esbuild builds the worker into the classic script the
test server serves.

## Tests

No test was weakened or skipped.

## Covers

- tooling/check/
