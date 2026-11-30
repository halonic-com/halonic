# Decision: a CI job runs the ToolScript Web Worker under its CSP in Chromium

- Task: HAL-17755
- Approval: Liam approved the plan on HAL-21869 and approves this note in review on HAL-17755
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:awIVJvCj+wFl1R9VF84+Sqf+1XBlCLVz5NGXM1Nq5s50DL89Cl+FR+aTZPnymT7uglrj6jE9CIifq0efAQ9sAQ==

## What changes

- `.github/workflows/ci.yml` gets a `toolscript-web` job. It runs only when
  `packages/adapters/toolscript-quickjs-web` or what it depends on changed, installs Playwright's
  Chromium and runs that package's `test:browser` script. It has `contents: read` and no secrets,
  and it is skipped on a signature-only push like the other area jobs. `ci-ok` waits for it.
- `tooling/check/src/test/ci-pr-signature-reuse.test.ts` lists the new job among those that skip on
  a signature-only push.

Triggers, rights, runners and secrets of the existing jobs don't change.

## Why

T4's Done when needs the Web Worker isolate tested in a real browser under
`default-src 'none'; connect-src 'none'; script-src 'self' 'wasm-unsafe-eval'`: `importScripts`,
`fetch` and `WebSocket` must fail inside the worker while QuickJS still runs. jsdom can't enforce a
CSP, so the test needs Chromium, and esbuild builds the worker into the classic script the test
server serves.

## Tests

No test was weakened or skipped. The signature-reuse test gains one job name; the new browser test
is added.

## Covers

- .github/
- tooling/check/
