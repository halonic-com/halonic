// A classic worker served with the same policy as the real one. It tries
// each way out the policy must close and runs one script in QuickJS, so the
// test sees both that the policy is in force and that the isolate still
// works under it. Each attempt reports `refused` or what got through.
// Named `.spec.ts` so the repo checks treat it as test code; Playwright runs
// only worker-csp.spec.ts, and the spec builds this file for the browser.

import { createQuickJsToolScriptIsolate } from "@halonicjs/adapter-toolscript-quickjs";
import { toolScriptDefaultLimits } from "@halonicjs/ports";

/** The parts of a classic worker's global scope the probe uses. */
interface ProbeScope {
  importScripts(...urls: string[]): void;
  addEventListener(type: "message", listener: (event: MessageEvent<string>) => void): void;
  postMessage(message: unknown): void;
}

const scope = globalThis as unknown as ProbeScope;

scope.addEventListener("message", (event) => {
  probe(event.data).then((outcomes) => scope.postMessage(outcomes), reportError);
});

async function probe(remoteOrigin: string): Promise<Record<string, string>> {
  const blobUrl = URL.createObjectURL(new Blob(["0"], { type: "text/javascript" }));
  return {
    "importScripts blob:": attempt(() => scope.importScripts(blobUrl)),
    "importScripts data:": attempt(() => scope.importScripts("data:text/javascript,0")),
    "importScripts remote": attempt(() => scope.importScripts(`${remoteOrigin}/acme.js`)),
    "fetch remote": await attemptAsync(() => fetch(`${remoteOrigin}/acme`)),
    "fetch own origin": await attemptAsync(() => fetch("/probe-worker.js")),
    WebSocket: await webSocket(remoteOrigin.replace(/^http/u, "ws")),
    // biome-ignore lint/security/noGlobalEval: the probe checks that the policy refuses eval.
    eval: attempt(() => globalThis.eval("0")),
    "new Function": attempt(() => new Function("return 0")()),
    quickjs: await quickJs(),
  };
}

function attempt(action: () => unknown): string {
  try {
    action();
    return "allowed";
  } catch {
    return "refused";
  }
}

async function attemptAsync(action: () => Promise<unknown>): Promise<string> {
  try {
    await action();
    return "allowed";
  } catch {
    return "refused";
  }
}

/** Chromium refuses a blocked socket either at once or with an `error` event. */
function webSocket(url: string): Promise<string> {
  return new Promise((resolve) => {
    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      resolve("refused");
      return;
    }
    socket.addEventListener("open", () => {
      socket.close();
      resolve("allowed");
    });
    socket.addEventListener("error", () => resolve("refused"));
  });
}

/** Compiles the QuickJS WASM module under the policy and runs a script in it. */
async function quickJs(): Promise<string> {
  const limits = toolScriptDefaultLimits.agent;
  const result = await createQuickJsToolScriptIsolate({ limits }).run({
    runId: "acme-probe",
    code: "export function run(ctx) { return ctx.input + 1; }",
    input: 41,
    functions: {},
    limits,
  });
  return result.ok ? `ran: ${JSON.stringify(result.output)}` : `failed: ${result.reason}`;
}
