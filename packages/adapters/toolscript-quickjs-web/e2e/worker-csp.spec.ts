import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { build } from "esbuild";
import { toolScriptWorkerCsp } from "../src/csp.ts";

// The Web Worker isolate in a real Chromium, under the policy its worker
// script is served with (ADR "Halonic ToolScript" 2.2, HAL-17755). Only CI
// runs it, in the toolscript-web job, which installs the browser; Vitest
// names the requirement (src/csp.test.ts).

let app: LocalServer;
let remote: LocalServer;

test.beforeAll(async () => {
  [app, remote] = await Promise.all([startAppServer(), startRemoteServer()]);
});

test.afterAll(async () => {
  await Promise.all([app?.close(), remote?.close()]);
});

test.beforeEach(async ({ page }) => {
  await page.goto(app.origin);
  await page.waitForFunction(() => "toolScriptCsp" in window);
});

test("serves the worker script with the worker policy", async ({ request }) => {
  const response = await request.get(`${app.origin}/toolscript-worker.js`);
  expect(response.headers()["content-security-policy"]).toBe(toolScriptWorkerCsp);
});

test("runs a ToolScript to its result in the Web Worker under the policy", async ({ page }) => {
  const result = await page.evaluate(() =>
    window.toolScriptCsp.run("export function run(ctx) { return ctx.input.n + 1; }", { n: 41 }),
  );
  expect(result).toMatchObject({ ok: true, output: 42, log: [] });
});

test("ends a busy script at its CPU limit", async ({ page }) => {
  const result = await page.evaluate(() =>
    window.toolScriptCsp.run("export function run() { for (;;) {} }", null, 200),
  );
  expect(result).toMatchObject({ ok: false, reason: "limit.cpu" });
});

test("closes importScripts, fetch, WebSocket, eval and new Function in the worker, and lets QuickJS compile", async ({
  page,
}) => {
  const outcomes = await page.evaluate(
    (remoteOrigin) => window.toolScriptCsp.probe(remoteOrigin),
    remote.origin,
  );
  expect(outcomes).toEqual({
    "importScripts blob:": "refused",
    "importScripts data:": "refused",
    "importScripts remote": "refused",
    "fetch remote": "refused",
    "fetch own origin": "refused",
    WebSocket: "refused",
    eval: "refused",
    "new Function": "refused",
    quickjs: "ran: 42",
  });
  expect(remote.connections()).toBe(0);
});

// The browser test's two local servers. The app server sends every response,
// the worker scripts' own included, with the worker policy; a dedicated
// worker takes its policy from its own script's response. The "remote"
// server stands in for another origin and only counts the connections it
// gets, so the test never touches the real network.

/** A server listening on 127.0.0.1 at a free port. */
interface LocalServer {
  readonly origin: string;
  /** How many connections it has had. */
  connections(): number;
  close(): Promise<void>;
}

const page =
  '<!doctype html><meta charset="utf-8"><title>acme</title><script src="/page.js"></script>';

const entries = {
  "page.js": new URL("./page/page.ts", import.meta.url),
  "toolscript-worker.js": new URL("../src/worker-entry.ts", import.meta.url),
  "probe-worker.js": new URL("./page/probe-worker.spec.ts", import.meta.url),
};

/** Builds each script as one classic script, as the app would serve it. */
async function buildScripts(): Promise<Map<string, string>> {
  const scripts = new Map<string, string>();
  for (const [name, entry] of Object.entries(entries)) {
    const output = await build({
      entryPoints: [fileURLToPath(entry)],
      bundle: true,
      format: "iife",
      platform: "browser",
      target: "es2022",
      write: false,
      logLevel: "error",
    });
    const [file] = output.outputFiles;
    if (file === undefined) throw new Error(`esbuild wrote nothing for ${name}.`);
    scripts.set(`/${name}`, file.text);
  }
  return scripts;
}

/** Starts the app server: the page and the scripts, every response with the worker policy. */
async function startAppServer(): Promise<LocalServer> {
  const scripts = await buildScripts();
  return listen(
    createServer((request, response) => {
      response.setHeader("Content-Security-Policy", toolScriptWorkerCsp);
      response.setHeader("Cache-Control", "no-store");
      const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
      const script = scripts.get(path);
      if (script !== undefined) {
        response.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
        response.end(script);
        return;
      }
      if (path === "/") {
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        response.end(page);
        return;
      }
      response.writeHead(404).end();
    }),
  );
}

/** Starts the stand-in for another origin, which answers nothing useful and counts connections. */
function startRemoteServer(): Promise<LocalServer> {
  return listen(createServer((_request, response) => response.writeHead(204).end()));
}

function listen(server: Server): Promise<LocalServer> {
  let connections = 0;
  server.on("connection", () => {
    connections += 1;
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        origin: `http://127.0.0.1:${port}`,
        connections: () => connections,
        close: () => close(server),
      });
    });
  });
}

function close(server: Server): Promise<void> {
  server.closeAllConnections();
  return new Promise((resolve, reject) =>
    server.close((error) => (error === undefined ? resolve() : reject(error))),
  );
}
