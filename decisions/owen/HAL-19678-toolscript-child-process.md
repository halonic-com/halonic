# Decision: ToolScript runs in a worker process of its own, over stdio

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-19678 (plan revision 2: Liam's approval and Julian's security sign-off)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:3ZjwgDIm2P2JAuBA8hN6ZEHvEbdVAixPGlBm9Iu8aiuc28GvZiI96p6Kmxb2B15r2Lqxj5m1t55tiPfUlDodBw==

The Node ToolScript isolate leaves its `worker_threads` worker for one child
process per run, the first step of the OS sandbox around it (plan PR 1).

- `tooling/check/process-starters.json`: `worker-run.ts` no longer starts
  anything. `worker-process.ts` starts the worker process (this Node, the
  fixed `worker-entry.ts`, no shell, three env keys, plain pipes), and
  `worker-watch.ts` runs `/bin/ps` and `/usr/sbin/lsof` on macOS to read the
  worker's memory and open files. `worker-entry.ts` no longer imports
  `worker_threads`, so its entry goes.
- Requirement `toolscript-quickjs-node.worker-isolate`: it now names the
  worker process, its env and flags, the one-run-per-process rule with a
  spare started ahead, the framed protocol and its failure, dropped stderr
  and the `limit.memory` kill. The CPU, wall-clock, cancel, host-function
  and input rules are unchanged.

No test was weakened or removed.

## Covers

- tooling/check/
- toolscript-quickjs-node.worker-isolate
- packages/adapters/toolscript-quickjs-node/src/worker-isolate.test.ts
- packages/adapters/toolscript-quickjs-node/src/worker-serve.test.ts
