# toolscript-quickjs-web.worker-csp

- Status: active
- Since: unreleased
- Source: ADR "Halonic ToolScript" (`docs/adr/2026-11-24-toolscript.md`, section 2.2), tasks HAL-17569 and HAL-17755, and Liam's plan approval on HAL-21869

The Web Worker isolate shall give the policy its worker script is served with as `toolScriptWorkerCsp`: `default-src 'none'; connect-src 'none'; script-src 'self' 'wasm-unsafe-eval'`. Under that policy, inside the worker, `importScripts` of a `blob:`, `data:` or other origin's URL, `fetch`, `WebSocket`, `eval` and `new Function` shall fail and the QuickJS WASM module shall compile and run a script; the browser test (`e2e/worker-csp.spec.ts`) shows this in Chromium in CI.

## Examples

- Given the worker script served with `toolScriptWorkerCsp`,
  when the worker calls `importScripts("data:text/javascript,0")`,
  then the call fails.
- Given the worker script served with `toolScriptWorkerCsp`,
  when it runs a script that returns `ctx.input + 1` with the input `41`,
  then the result is `42`.
