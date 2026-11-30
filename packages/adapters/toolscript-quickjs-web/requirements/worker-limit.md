# toolscript-quickjs-web.worker-limit

- Status: active
- Since: unreleased
- Source: task HAL-17755 and Liam's plan approval on HAL-21869

The Web Worker isolate shall run at most `maxWorkers` workers at once, 4 by default or the browser's `hardwareConcurrency` when that is lower, and start the runs waiting for one in the order they came. A run's CPU and wall-clock limits shall start when its worker has started, not while it waits. A waiting run whose signal aborts shall leave the queue with `toolscript.cancelled` and never start a worker. A limit below 1 or not a whole number shall be refused.

## Examples

- Given `maxWorkers` 1 and three runs, the second cancelled while it waits,
  when they run,
  then the first and third each start a worker in turn and the second starts none.
