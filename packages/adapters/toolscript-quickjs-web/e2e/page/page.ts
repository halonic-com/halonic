// The test page's script: the parent side of the Web Worker isolate, with
// the real worker at /toolscript-worker.js, and a probe worker served under
// the same policy. The spec calls both through `window.toolScriptCsp`.

import type { ToolScriptData, ToolScriptIsolateResult } from "@halonicjs/ports";
import { createWebWorkerToolScriptIsolate } from "../../src/index.ts";

/** What the spec calls on the page. */
export interface ToolScriptCspPage {
  /** Runs `code` with `input` through the Web Worker isolate. */
  run(code: string, input: ToolScriptData, cpuMs?: number): Promise<ToolScriptIsolateResult>;
  /** Runs the probe worker against `remoteOrigin` and gives what each attempt did. */
  probe(remoteOrigin: string): Promise<Record<string, string>>;
}

declare global {
  interface Window {
    toolScriptCsp: ToolScriptCspPage;
  }
}

const isolate = createWebWorkerToolScriptIsolate({
  workerUrl: new URL("/toolscript-worker.js", location.href),
  maxWorkers: 1,
});

window.toolScriptCsp = {
  run: (code, input, cpuMs) =>
    isolate.run({
      runId: crypto.randomUUID(),
      code,
      input,
      functions: {},
      limits: { ...isolate.limits, ...(cpuMs === undefined ? {} : { cpuMs }) },
    }),
  probe: (remoteOrigin) =>
    new Promise((resolve, reject) => {
      const worker = new Worker("/probe-worker.js", { type: "classic" });
      worker.addEventListener("message", (event: MessageEvent<Record<string, string>>) => {
        worker.terminate();
        resolve(event.data);
      });
      worker.addEventListener("error", (event) => {
        worker.terminate();
        reject(new Error(`The probe worker failed: ${event.message}`));
      });
      worker.postMessage(remoteOrigin);
    }),
};
