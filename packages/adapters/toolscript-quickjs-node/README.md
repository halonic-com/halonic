# @halonicjs/adapter-toolscript-quickjs-node

Runs each ToolScript in the QuickJS isolate (`@halonicjs/adapter-toolscript-quickjs`) inside a
worker process of its own that talks to the parent over its stdio pipes only, so a busy or broken
script never holds or shares the Node process (ADR "Halonic ToolScript", sections 2.2 and 2.3;
HAL-19678). The OS sandbox around that process comes next (bwrap and seccomp on Linux,
`sandbox-exec` on macOS).

- **Layer:** adapters
- **Owner:** tomas
- **Runtime:** node
- **Public API:** `@halonicjs/adapter-toolscript-quickjs-node`

## How a run is kept apart

- **A worker per run.** Each run takes a new worker process started from the fixed file
  `src/worker-entry.ts` with this Node, no shell, three env keys (`PATH`, `TZ`, `LANG`), no `argv`
  and a capped V8 heap. Its stdin and stdout pipes are the only channel: the worker says `ready`, the
  parent sends one `run`, the worker answers `started`, then one result, and exits.
- **What `ready` and `started` cover.** The worker compiles its QuickJS engine (an empty warm-up run)
  before it says `ready`, so the start limit (10 s) covers the compile and the CPU kill below counts
  only the run. Nothing from the request may run before `started`, because until then only the start
  limit is over it (`src/worker-serve.ts`).
- **No host functions.** A request with any is refused with `toolscript.failed`, and an input that isn't
  plain data (a secret handle included) with `toolscript.bad-input`, before a worker starts. That fits
  `rule` steps, which run with `functions: {}`. Forwarding host functions over the pipes comes with the
  agent ToolScript host (T9).
- **The parent decides.** It checks the result's shape with `@halonicjs/schema-kit`, measures the output itself against
  `outputBytes`, and reports its own limits, never the worker's.
- **Hard kill.** From `started`, the parent kills the worker process at its CPU limit plus
  `workerKillGraceMs` (500 ms) with `limit.cpu`, for a native operation that never reaches QuickJS's
  interrupt check, and at its wall clock with `limit.wall-clock`. It also kills it on cancel. Every
  way out kills it.
  On Linux and macOS the parent also watches the worker's memory and open files from the moment it
  sends the run (`src/worker-run.ts`), before `started`, and kills it with `limit.memory` when they
  grow past the watch's limits. On other systems there is no such watch (`usageReader` in
  `src/worker-watch.ts`); on Windows only the 64 MiB V8 heap cap and QuickJS's fixed-size WASM memory
  bound a worker's memory.
  Both the CPU kill and QuickJS's own CPU meter measure wall-clock time, so on a very busy machine a run
  that stops on another limit (memory, say) can still end on `limit.cpu`. Now that the compile is
  outside the window, that is rare; if it shows up, look at the machine's load first.
- **A cap on workers.** At most `maxWorkers` run at once (4, or fewer cores), the rest waiting in order;
  their limits start only when their worker has started.

It passes `@halonicjs/testing-toolscript-fence`, with the cases that call a host function left out by
name (`src/fence.test.ts`).

The npm package of the CLI is one bundled file and doesn't ship `worker-entry.ts` yet, so only the
repository's `halonic serve` uses this isolate for now.

## Example

```ts
import { createNodeWorkerToolScriptIsolate } from "@halonicjs/adapter-toolscript-quickjs-node";

const isolate = createNodeWorkerToolScriptIsolate();
const result = await isolate.run({
  runId: "acme-run-1",
  code: "export function run(ctx) { return ctx.input.prs.slice(1); }",
  input: { prs: [5, 7, 9] },
  functions: {},
  limits: isolate.limits,
});
// result: { ok: true, output: [7, 9], log: [], limits: … }
```
