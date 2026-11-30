# @halonicjs/adapter-toolscript-quickjs-web

Runs each ToolScript in the QuickJS isolate inside a dedicated Web Worker of its own, so a busy
script never holds the page, terminated at its CPU limit, at its wall clock and on cancel.

- **Layer:** adapters
- **Owner:** mateo
- **Runtime:** web
- **Public API:** `@halonicjs/adapter-toolscript-quickjs-web`

It takes no host functions: a request with any is refused, as is an input holding a secret handle.
The parent checks every result itself with the same checks as the Node worker
(`@halonicjs/adapter-toolscript-quickjs`), and runs at most `maxWorkers` workers at once.

## Serving the worker

The app builds `src/worker-entry.ts` as one classic script (an IIFE) and serves it from its own
origin with `toolScriptWorkerCsp` as its `Content-Security-Policy` header. A dedicated worker takes
its policy from its own script's response, so the page's policy doesn't cover it. Under it the worker
can compile the QuickJS WASM module but can't load other scripts, `eval`, `fetch` or open a socket.
The Tauri app delivers it with T9 (HAL-17591).

## Example

```ts
const isolate = createWebWorkerToolScriptIsolate({
  workerUrl: new URL("/toolscript-worker.js", location.href),
});
const result = await isolate.run({ runId, code, input, functions: {}, limits: isolate.limits });
```

## Tests

`pnpm test` runs the parent's side and the fence suite under Node, with a stand-in that carries
the worker's messages. `pnpm test:browser` runs `e2e/worker-csp.spec.ts` in Chromium against the real
worker under the policy; only CI runs it, in the `toolscript-web` job.
