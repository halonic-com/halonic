/**
 * The sign-in ports the Worker builds from its `env`, behind `host/server`'s many-user sign-in
 * routes, inside workerd, against a fake Cloud. Run by `cloud-sign-in-config.test.ts`.
 */

import { CloudSessionVerifier, createServer, type ServerPorts } from "@halonicjs/host-server";
import { verifyRequest } from "@halonicjs/host-signed-request";
import { describe, expect, it } from "vitest";
import { cloudSignInPortsOf } from "../cloud-sign-in-config.ts";
import { goldenCloudSignInEnv } from "./cloud-sign-in-env.ts";

const host = "deploy.acme.example";
const cookieName = "__Host-acme-session";

/** A port this test doesn't expect the server to touch: any call fails the test loudly. */
function unusedPort<Port extends object>(name: string): Port {
  return new Proxy({} as Port, {
    get: (_target, property) => {
      if (property === "then") return undefined;
      return () => {
        throw new Error(`The test didn't expect ${name}.${String(property)} to be called.`);
      };
    },
  });
}

/** What the fake Cloud received, after workerd's own `Request` took the ports' options. */
interface Received {
  readonly request: Request;
  readonly verified: boolean;
}

/** A many-user server whose sign-in ports come from the Worker's `env` and reach `cloud`. */
async function signInServer(cloud: (request: Request) => Response) {
  const env = await goldenCloudSignInEnv();
  const received: Received[] = [];
  const cloudSignIn = await cloudSignInPortsOf(env, {
    // workerd's `Request` refuses options its `fetch` refuses, such as `redirect: "error"`.
    fetch: async (input, init) => {
      const request = new Request(input, init);
      const verified = await verifyRequest(
        {
          method: request.method,
          url: request.url,
          headers: request.headers,
          body: new Uint8Array(await request.clone().arrayBuffer()),
        },
        {
          direction: "deployment-to-cloud",
          findKey: async (id) =>
            id === env.HALONIC_CLOUD_DEPLOYMENT_KEY_ID
              ? { publicKey: env.publicKey, product: env.HALONIC_CLOUD_PRODUCT }
              : undefined,
          nonces: { remember: async () => "new" },
          clock: { now: () => new Date() },
        },
      );
      received.push({ request, verified: verified.ok });
      return cloud(request);
    },
  });
  if (cloudSignIn === undefined) throw new Error("The env turned no sign-in on.");
  const ports: ServerPorts = {
    runs: unusedPort("runs"),
    runStore: unusedPort("runStore"),
    secrets: unusedPort("secrets"),
    passwordHasher: unusedPort("passwordHasher"),
    coordination: unusedPort("coordination"),
    modelSettings: unusedPort("modelSettings"),
    webhooks: unusedPort("webhooks"),
    requestCounts: unusedPort("requestCounts"),
    trust: { check: async () => ({ state: "trusted", message: "Trusted." }) },
    errorLog: {
      record: (error) => {
        throw error;
      },
    },
    clock: { now: () => new Date() },
    ids: { next: (prefix) => `${prefix}${crypto.randomUUID()}` },
  };
  const server = createServer({
    config: {
      deploymentId: "acme",
      version: "0.1.0",
      minAppVersion: "0.1.0",
      allowedHosts: [host],
      maxBodyBytes: 4096,
    },
    ports,
    manyUsers: {
      verifier: new CloudSessionVerifier({
        signInOrigin: cloudSignIn.signInOrigin,
        product: cloudSignIn.product,
        keySet: unusedPort("keySet"),
        revokedSessions: unusedPort("revokedSessions"),
      }),
      cookieName,
      scopedRuns: () => unusedPort("the scoped run ports"),
      cloudSignIn,
    },
  });
  return { server, received };
}

describe("the Worker's Cloud sign-in ports", () => {
  it("exchange Cloud's code for a session, signed and without following a redirect", async () => {
    const tokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const { server, received } = await signInServer(() =>
      Response.json({
        session: { id: "ses_1", endUserId: "eu_1", expiresAt },
        token: "token-1",
        tokenExpiresAt,
        refreshCredential: "credential-1",
      }),
    );

    const start = await server.handle(
      new Request(`https://${host}/api/sign-in`, { headers: { host } }),
    );
    const state = new URL(start.headers.get("location") ?? "").searchParams.get("state");
    // The browser sends back the `state` cookie the start set.
    const stateCookie = start.headers.getSetCookie()[0]?.split(";")[0] ?? "";
    const answer = await server.handle(
      new Request(`https://${host}/api/sign-in/return?code=code-1&state=${state}`, {
        headers: { host, cookie: stateCookie },
      }),
    );

    expect(answer.status).toBe(303);
    expect(answer.headers.getSetCookie().join("\n")).toContain(`${cookieName}=token-1`);
    expect(received).toHaveLength(1);
    expect(received[0]?.request.url).toBe("https://signin.acme.example/v1/app-sessions/exchange");
    expect(received[0]?.request.redirect).toBe("manual");
    expect(received[0]?.verified).toBe(true);
  });
});
