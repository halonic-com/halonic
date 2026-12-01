# toolscript-quickjs-node.worker-isolate

- Status: active
- Since: unreleased
- Source: ADR "Halonic ToolScript" (`docs/adr/2026-11-24-toolscript.md`, sections 2.2 and 2.3), task HAL-18669 and Liam's plan approval there; task HAL-19678 (plan revision 2, Liam's approval and Julian's security sign-off)

The Node worker isolate shall run each ToolScript in the QuickJS isolate inside a worker process of its own, started with this Node and no shell, with only the env keys `PATH=/nonexistent`, `TZ=UTC` and `LANG=C.UTF-8`, no argv, the Node flags `--max-old-space-size=64`, `--disallow-code-generation-from-strings` and `--no-addons` and no `--allow-*` flag, and exactly three plain pipes, and with the agent limits unless it is given others. A worker process shall serve one run only; the isolate shall keep one more started ahead with no run, code or grant. The parent and the worker shall talk only in frames of a 4-byte length and JSON of at most 1 MiB, in the order `ready`, `run`, `started`, `result`, each shape strict; a frame that is longer, isn't JSON, has another shape or key, or comes out of order shall end the run with `toolscript.failed` and the message "The run's worker broke the protocol.". A request whose `run` frame would be over 1 MiB shall end with `toolscript.failed` and the message "The script is too large to run." before it waits for a slot or takes a worker. What the worker writes to stderr shall be read and dropped. On Linux and macOS the parent shall read the worker's memory and open files itself (on Linux every 100 ms from `/proc`, checking the process start time; on macOS every second with `ps` and `lsof`) and kill it over 256 MiB or 256 open files with `limit.memory`. It shall take no host functions: a request with any shall end with `toolscript.failed` and the message "This isolate takes no host functions.", and an input that isn't plain data, a secret handle included, with `toolscript.bad-input`, both before a worker starts. From the moment the worker says it has started, the parent shall terminate it at its CPU limit plus 500 ms with `limit.cpu`, at its wall clock with `limit.wall-clock`, and when the run's signal aborts with `toolscript.cancelled`; a worker that crashes, exits without a result or doesn't start within 10 seconds shall end the run with `toolscript.failed` and never the worker's error text. A result that can't be checked shall end the run with `toolscript.failed` and the message "The run's result couldn't be checked.", and the worker shall be terminated. No worker shall outlive its run, and a worker whose parent's pipe closes shall exit.

## Examples

- Given a script that returns `ctx.input.n + 1` and the input `{ "n": 41 }`,
  when it runs,
  then the result is `42`.
- Given a worker stuck in a native loop that never reaches QuickJS's interrupt check and a CPU limit of 200 ms,
  when it runs,
  then the run ends with `limit.cpu` no sooner than 700 ms after it started.
- Given a worker that writes a frame with a `runId` key next to its result,
  when it runs,
  then the run ends with `toolscript.failed`, "The run's worker broke the protocol.".
- Given a worker that keeps allocating native memory,
  when it runs on Linux,
  then it is killed and the run ends with `limit.memory`, while the parent goes on.
- Given a request with the host function `acme.ping`,
  when it runs,
  then it ends with `toolscript.failed` and no worker starts.
