/**
 * The API behind the real Worker inside workerd: real Durable Objects keep the
 * login limit, the sessions and the daily count. Run by `serve-workerd.test.ts`.
 */

import { env } from "cloudflare:workers";
import {
  type IndexedHubs,
  type IndexedRoutine,
  writeDefinitionSnapshot,
} from "@halonicjs/adapter-cloudflare-storage";
import { createPbkdf2ChainHasher } from "@halonicjs/adapter-password-pbkdf2";
import type { RunExecutor } from "@halonicjs/ports";
import { describe, expect, it } from "vitest";
import type { RuntimeEnv } from "../env.ts";
import { scopedKeyPrefix } from "../runtime.ts";
import { serveRequest } from "../serve.ts";

export { CoordinationObject, RoutinesObject, RunObject } from "../index.ts";

const host = "halonic.example.com";
const password = "a password made up for this test";

let configured: RuntimeEnv | undefined;

/** The deployment these cases run against, made on first use: the password hash costs six PBKDF2 runs. */
async function deployment(): Promise<RuntimeEnv> {
  configured ??= {
    ...(env as unknown as RuntimeEnv),
    HALONIC_SECRET_TOKEN_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    HALONIC_SECRET_SERVE_PASSWORD: await createPbkdf2ChainHasher().hash(password),
    HALONIC_ALLOWED_HOSTS: host,
    HALONIC_DEPLOYMENT_ID: "serve-spec",
  } as unknown as RuntimeEnv;
  return configured;
}

/** The `acme` hub as the deployer's run-definitions index has it: one workflow that ends at once. */
const acmeDefinitions = {
  acme: {
    hubId: "acme",
    workflows: {
      "handle-order": {
        version: 1,
        id: "handle-order",
        name: "Handle an order",
        initial: "done",
        context: {},
        states: { done: { type: "final", on: [] } },
        layout: {},
      },
    },
    agents: {},
    collections: {},
    knowledge: {},
    skills: {},
    connectors: {},
  },
} as unknown as IndexedHubs;

/** Writes the scope's snapshot: the given routines, and the `acme` hub's run definitions. */
async function writeSnapshot(scope: string, routines: readonly IndexedRoutine[]): Promise<void> {
  const bucket = (await deployment()).DEFINITIONS as unknown as Parameters<
    typeof writeDefinitionSnapshot
  >[0];
  await writeDefinitionSnapshot(
    bucket,
    {},
    { routines, runDefinitions: { hubs: acmeDefinitions, files: [] } },
    scopedKeyPrefix(scope),
  );
}

// Each case gets storage of its own, so the counts of one never reach another.
let scope = 0;
function nextScope(): string {
  scope += 1;
  return `serve-spec-${scope}`;
}

async function ask(
  path: string,
  options: { method?: string; body?: unknown; host?: string; scope?: string; env?: object } = {},
): Promise<Response> {
  const requestHost = options.host ?? host;
  return serveRequest(
    new Request(`https://${requestHost}${path}`, {
      method: options.method ?? "GET",
      headers: {
        host: requestHost,
        "content-type": "application/json",
        "cf-connecting-ip": "203.0.113.7",
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    }),
    { ...(await deployment()), ...options.env } as RuntimeEnv,
    { scope: options.scope ?? nextScope() },
  );
}

describe("the API in workerd", () => {
  it("answers hello on the listed host and refuses the preview address", async () => {
    expect((await ask("/api/hello")).status).toBe(200);
    expect((await ask("/api/hello", { host: "version-1.halonic.workers.dev" })).status).toBe(421);
  });

  it("signs in with the right password and refuses a wrong one", async () => {
    const scope = nextScope();
    const wrong = await ask("/api/login", { method: "POST", body: { password: "nope" }, scope });
    expect(wrong.status).toBe(401);
    const right = await ask("/api/login", { method: "POST", body: { password }, scope });
    expect(right.status).toBe(200);
    expect(right.headers.get("set-cookie")).toContain("HttpOnly");
  });

  it("ends a session in the Durable Object once the password is set again", async () => {
    const scope = nextScope();
    const login = await ask("/api/login", { method: "POST", body: { password }, scope });
    const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const session = async (env: object = {}) =>
      serveRequest(
        new Request(`https://${host}/api/session`, {
          headers: { host, cookie, "cf-connecting-ip": "203.0.113.7" },
        }),
        { ...(await deployment()), ...env } as RuntimeEnv,
        { scope },
      );
    expect((await session()).status).toBe(200);
    // The same password hashed again gets a new salt, as `halonic secret set` gives it.
    const rehashed = await createPbkdf2ChainHasher().hash(password);
    expect((await session({ HALONIC_SECRET_SERVE_PASSWORD: rehashed })).status).toBe(401);
    expect((await session()).status).toBe(401);
  });

  it("gives no API route without a session", async () => {
    expect((await ask("/api/trust")).status).toBe(401);
  });

  it("answers 429 to signed-in requests past the daily ceiling, from the counter in the Durable Object", async () => {
    const scope = nextScope();
    const withCeiling = { HALONIC_DAILY_REQUESTS: "2" };
    const configured = { ...(await deployment()), ...withCeiling } as RuntimeEnv;
    const login = await ask("/api/login", {
      method: "POST",
      body: { password },
      scope,
      env: withCeiling,
    });
    const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const session = () =>
      serveRequest(
        new Request(`https://${host}/api/session`, {
          headers: { host, cookie, "cf-connecting-ip": "203.0.113.7" },
        }),
        configured,
        { scope },
      );
    // Requests without a session aren't counted, so they can't use up the day.
    for (let call = 0; call < 3; call += 1) {
      expect((await ask("/api/hello", { scope, env: withCeiling })).status).toBe(200);
    }
    const statuses: number[] = [];
    for (let call = 0; call < 3; call += 1) {
      statuses.push((await session()).status);
    }
    expect(statuses).toEqual([200, 200, 429]);
  });

  it("starts a run from the snapshot's index once signed in, and answers 404 for a workflow it lacks", async () => {
    const scope = nextScope();
    await writeSnapshot(scope, []);
    const login = await ask("/api/login", { method: "POST", body: { password }, scope });
    const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const configured = await deployment();
    const start = (workflowId: string) =>
      serveRequest(
        new Request(`https://${host}/api/runs`, {
          method: "POST",
          headers: {
            host,
            cookie,
            "content-type": "application/json",
            "cf-connecting-ip": "203.0.113.7",
          },
          body: JSON.stringify({ hubId: "acme", workflowId, input: {} }),
        }),
        configured,
        { scope },
      );
    const started = await start("handle-order");
    expect(started.status).toBe(200);
    expect(await started.json()).toMatchObject({ hubId: "acme", workflowId: "handle-order" });
    expect((await start("nothing")).status).toBe(404);
  });

  describe("webhooks from the routines in the snapshot", () => {
    const hookSecret = "a webhook secret made up for this test";
    /** The routine `orders.routine.yaml` of the `acme` hub holds, as the deployer's index lists it. */
    const orders: IndexedRoutine = {
      hub: "acme",
      routine: {
        version: 1,
        id: "orders",
        name: "Orders",
        enabled: true,
        trigger: { webhook: { secret: "acme-hook", headers: [] } },
        run: { workflow: "handle-order", input: { order: "{{trigger.body.id}}" } },
        overlap: "skip",
        catchUp: "last",
      },
    };

    /** A scope whose snapshot holds one webhook routine, and a executor that records what it is asked to start. */
    async function withRoutine(routine: IndexedRoutine = orders) {
      const scope = nextScope();
      await writeSnapshot(scope, [routine]);
      const started: unknown[] = [];
      const start = async (request: unknown) => {
        started.push(request);
        return { id: "run_1" };
      };
      const runs = { start, startAgent: start } as unknown as RunExecutor;
      return { scope, started, runs };
    }

    async function sign(delivery: string, timestamp: string, body: string): Promise<string> {
      const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(hookSecret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
      );
      const signature = await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(`${delivery}.${timestamp}.${body}`),
      );
      return Array.from(new Uint8Array(signature), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
    }

    async function deliver(
      setup: { scope: string; runs?: RunExecutor },
      options: { address?: string; delivery?: string; signedWith?: string } = {},
    ): Promise<Response> {
      const body = '{"id":"o-7"}';
      const delivery = options.delivery ?? "d-1";
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = options.signedWith ?? (await sign(delivery, timestamp, body));
      return serveRequest(
        new Request(`https://${host}/api/webhooks/${options.address ?? "acme/orders"}`, {
          method: "POST",
          headers: {
            host,
            "content-type": "application/json",
            "x-halonic-delivery": delivery,
            "x-halonic-timestamp": timestamp,
            "x-halonic-signature": `sha256=${signature}`,
          },
          body,
        }),
        {
          ...(await deployment()),
          HALONIC_SECRET_ACME_HOOK: hookSecret,
        } as unknown as RuntimeEnv,
        { scope: setup.scope, ...(setup.runs === undefined ? {} : { runs: setup.runs }) },
      );
    }

    it("starts the routine's run for a signed delivery", async () => {
      const setup = await withRoutine();
      const response = await deliver(setup);
      expect(response.status).toBe(202);
      expect(await response.json()).toEqual({ runId: "run_1" });
      expect(setup.started).toMatchObject([
        { hubId: "acme", workflowId: "handle-order", input: { order: "o-7" } },
      ]);
    });

    it("starts the routine's run with the Worker's own runs, and refuses the delivery again", async () => {
      const { scope } = await withRoutine();
      const first = await deliver({ scope });
      expect(first.status).toBe(202);
      const { runId } = (await first.json()) as { runId?: unknown };
      expect(typeof runId).toBe("string");
      expect((await deliver({ scope })).status).toBe(409);
    });

    it("refuses a bad signature and starts nothing", async () => {
      const setup = await withRoutine();
      const response = await deliver(setup, { signedWith: "0".repeat(64) });
      expect(response.status).toBe(401);
      expect(setup.started).toEqual([]);
    });

    it("refuses a delivery it has already accepted", async () => {
      const setup = await withRoutine();
      expect((await deliver(setup)).status).toBe(202);
      const again = await deliver(setup);
      expect(again.status).toBe(409);
      expect(setup.started).toHaveLength(1);
    });

    it("answers an address with no routine as it answers a bad signature", async () => {
      const setup = await withRoutine();
      const known = await deliver(setup, { signedWith: "0".repeat(64) });
      const unknown = await deliver(setup, { address: "acme/nothing" });
      expect(unknown.status).toBe(known.status);
      expect(await unknown.text()).toBe(await known.clone().text());
      expect(setup.started).toEqual([]);
    });

    it("answers a routine that is switched off as an unknown address", async () => {
      const setup = await withRoutine({
        ...orders,
        routine: { ...orders.routine, enabled: false },
      });
      const response = await deliver(setup);
      expect(response.status).toBe(401);
      expect(setup.started).toEqual([]);
    });
  });

  describe("the provider keys", () => {
    const keyName = "canary-provider";
    const canaryKey = "sk-canary-provider-key-1234";
    const canaryEnv = { HALONIC_SECRET_CANARY_PROVIDER: canaryKey };

    /** A request on the key route from a signed-in session, over the given scheme. */
    async function keyRequest(
      method: string,
      scheme: "http" | "https",
      options: { env?: object; name?: string } = {},
    ): Promise<{ response: Response; text: string }> {
      const scope = nextScope();
      // The session is made over the scheme of the write, since its cookie's name depends on it.
      const login = await serveRequest(
        new Request(`${scheme}://${host}/api/login`, {
          method: "POST",
          headers: { host, "content-type": "application/json", "cf-connecting-ip": "203.0.113.7" },
          body: JSON.stringify({ password }),
        }),
        await deployment(),
        { scope },
      );
      const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
      const response = await serveRequest(
        new Request(`${scheme}://${host}/api/secrets/${options.name ?? keyName}`, {
          method,
          headers: {
            host,
            cookie,
            "content-type": "application/json",
            "cf-connecting-ip": "203.0.113.7",
          },
          ...(method === "PUT" ? { body: JSON.stringify({ value: "sk-new-value-5678" }) } : {}),
        }),
        { ...(await deployment()), ...options.env } as RuntimeEnv,
        { scope },
      );
      return { response, text: await response.clone().text() };
    }

    it("says whether a key is set, and never its value", async () => {
      const set = await keyRequest("GET", "https", { env: canaryEnv });
      expect(set.response.status).toBe(200);
      expect(JSON.parse(set.text)).toEqual({ stored: true });
      const missing = await keyRequest("GET", "https");
      expect(JSON.parse(missing.text)).toEqual({ stored: false });
    });

    it("refuses a write over plain http with 403 before the store is asked", async () => {
      const { response, text } = await keyRequest("PUT", "http", { env: canaryEnv });
      expect(response.status).toBe(403);
      expect(JSON.parse(text)).toMatchObject({ code: "secure_connection_required" });
      expect(text).not.toContain(canaryKey);
    });

    for (const method of ["PUT", "DELETE"]) {
      it(`refuses ${method} over https with 409 and says nothing about the key`, async () => {
        const { response, text } = await keyRequest(method, "https", { env: canaryEnv });
        expect(response.status).toBe(409);
        expect(response.headers.get("cache-control")).toBe("no-store");
        expect(JSON.parse(text)).toMatchObject({ code: "keys_read_only" });
        expect(text).not.toContain(canaryKey);
        expect(text).not.toContain("sk-new-value-5678");
        expect(text).not.toContain(keyName);
      });
    }

    it("leaves the key as it was after a refused write", async () => {
      await keyRequest("PUT", "https", { env: canaryEnv });
      const after = await keyRequest("GET", "https", { env: canaryEnv });
      expect(JSON.parse(after.text)).toEqual({ stored: true });
    });

    it("answers 503 and names nothing when the deployment lacks a secret", async () => {
      const { response, text } = await keyRequest("PUT", "https", {
        env: { ...canaryEnv, HALONIC_SECRET_TOKEN_KEY: undefined },
      });
      expect(response.status).toBe(503);
      expect(JSON.parse(text)).toEqual({ code: "unavailable", message: "The server isn't ready." });
      expect(text).not.toContain("TOKEN_KEY");
    });
  });
});
