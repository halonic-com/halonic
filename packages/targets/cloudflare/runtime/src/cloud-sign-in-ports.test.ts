import { importPublicKey, verifyRequest } from "@halonicjs/host-signed-request";
import {
  goldenPublicKey,
  goldenRandomBytes,
  goldenRequest,
  goldenSigningKey,
  goldenTimeMs,
} from "@halonicjs/host-signed-request/golden";
import { verifies } from "@halonicjs/testing-spec";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CloudSignInUnavailable,
  cloudSignInBodyLimitBytes,
  cloudSignInPorts,
  cloudSignInTimeoutMs,
} from "./cloud-sign-in-ports.ts";

interface SentRequest {
  readonly url: string;
  readonly init: RequestInit;
  readonly headers: Headers;
  readonly body: Uint8Array;
}

const signInOrigin = "https://signin.example.com";

/** Ports with the golden key, time and nonce, in front of a fake Cloud that answers with `cloud`. */
async function portsFor(cloud: (request: SentRequest) => Promise<Response>) {
  const sent: SentRequest[] = [];
  const ports = cloudSignInPorts({
    signInOrigin,
    product: goldenRequest.product,
    key: await goldenSigningKey(),
    clock: { now: () => new Date(goldenTimeMs) },
    randomBytes: goldenRandomBytes,
    fetch: async (url, init = {}) => {
      const request = {
        url: String(url),
        init,
        headers: new Headers(init.headers),
        body: new Uint8Array(await new Response(init.body).arrayBuffer()),
      };
      sent.push(request);
      return cloud(request);
    },
  });
  return { ports, sent };
}

const json = (status: number, body: unknown) => async () => Response.json(body, { status });
const empty = (status: number) => async () => new Response(null, { status });

const sessionBody = {
  session: { id: "ses_1", endUserId: "usr_1", expiresAt: "2026-02-01T00:00:00.000Z" },
  token: "token-1",
  tokenExpiresAt: "2026-01-01T00:15:00.000Z",
  refreshCredential: "credential-2",
};

const session = {
  token: "token-1",
  tokenEndsAt: Date.parse("2026-01-01T00:15:00.000Z"),
  refreshCredential: "credential-2",
  sessionEndsAt: Date.parse("2026-02-01T00:00:00.000Z"),
};

/** What a call threw, so its reason and status can be checked. */
async function failureOf(call: Promise<unknown>): Promise<CloudSignInUnavailable> {
  const error = await call.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  if (!(error instanceof CloudSignInUnavailable))
    throw new Error(`expected a CloudSignInUnavailable, got ${String(error)}`);
  return error;
}

afterEach(() => {
  vi.useRealTimers();
});

verifies("runtime.cloud-sign-in-ports", () => {
  describe("exchange", () => {
    it("posts the code and state, signed with the deployment key, and gives Cloud's session", async () => {
      const { ports, sent } = await portsFor(json(200, sessionBody));

      expect(await ports.exchange("code-1", "state-1")).toEqual({ ok: true, session });

      const request = sent[0];
      if (request === undefined) throw new Error("nothing was sent");
      expect(sent).toHaveLength(1);
      expect(request.url).toBe(`${signInOrigin}/v1/app-sessions/exchange`);
      expect(request.init.method).toBe("POST");
      expect(request.init.redirect).toBe("manual");
      expect(JSON.parse(new TextDecoder().decode(request.body))).toEqual({
        code: "code-1",
        state: "state-1",
      });
      const publicKey = await importPublicKey(goldenPublicKey);
      if (!publicKey.ok) throw new Error(publicKey.error);
      const verified = await verifyRequest(
        { method: "POST", url: request.url, headers: request.headers, body: request.body },
        {
          direction: "deployment-to-cloud",
          findKey: async () => ({ publicKey: publicKey.value, product: goldenRequest.product }),
          nonces: { remember: async () => "new" },
          clock: { now: () => new Date(goldenTimeMs) },
        },
      );
      expect(verified.ok).toBe(true);
    });

    it("gives Cloud's refusal code for a 400", async () => {
      const { ports } = await portsFor(json(400, { error: { code: "signin.link_expired" } }));

      expect(await ports.exchange("code-1", "state-1")).toEqual({
        ok: false,
        refusal: "signin.link_expired",
      });
    });

    it("throws for a 400 without a refusal code, and for a session that isn't one", async () => {
      const refusal = await portsFor(json(400, { error: {} }));
      expect(await failureOf(refusal.ports.exchange("c", "s"))).toMatchObject({
        reason: "body",
        status: 400,
      });

      const noToken = await portsFor(json(200, { ...sessionBody, token: "" }));
      expect(await failureOf(noToken.ports.exchange("c", "s"))).toMatchObject({
        reason: "body",
        status: 200,
      });

      const badTime = await portsFor(json(200, { ...sessionBody, tokenExpiresAt: "soon" }));
      expect(await failureOf(badTime.ports.exchange("c", "s"))).toMatchObject({ reason: "body" });

      const notJson = await portsFor(async () => new Response("<html>", { status: 200 }));
      expect(await failureOf(notJson.ports.exchange("c", "s"))).toMatchObject({ reason: "body" });
    });

    it("throws for any other answer, with the status and never the body", async () => {
      for (const status of [302, 401, 403, 404, 500, 503]) {
        const { ports } = await portsFor(json(status, { error: { code: "secret-in-body" } }));

        const error = await failureOf(ports.exchange("code-1", "state-1"));

        expect(error).toMatchObject({
          path: "/v1/app-sessions/exchange",
          reason: "status",
          status,
        });
        expect(error.message).not.toContain("secret-in-body");
        expect(error.message).not.toContain("code-1");
      }
    });
  });

  describe("refresh", () => {
    it("posts the credential and gives the next session", async () => {
      const { ports, sent } = await portsFor(json(200, sessionBody));

      expect(await ports.refresh("credential-1")).toEqual({ ok: true, session });
      expect(sent[0]?.url).toBe(`${signInOrigin}/v1/app-sessions/refresh`);
      expect(JSON.parse(new TextDecoder().decode(sent[0]?.body))).toEqual({
        refreshCredential: "credential-1",
      });
    });

    it("gives the end reason for a 403 session.ended", async () => {
      const { ports } = await portsFor(
        json(403, { error: { code: "session.ended", reason: "signed_out" } }),
      );

      expect(await ports.refresh("credential-1")).toEqual({ ok: false, ended: "signed_out" });
    });

    it("gives an end with no reason for a 401 with no body", async () => {
      const { ports } = await portsFor(empty(401));

      expect(await ports.refresh("credential-1")).toEqual({ ok: false, ended: null });
    });

    it("throws for a 403 that isn't session.ended with a reason, and for a 503", async () => {
      const otherCode = await portsFor(json(403, { error: { code: "forbidden", reason: "x" } }));
      expect(await failureOf(otherCode.ports.refresh("c"))).toMatchObject({
        reason: "body",
        status: 403,
      });

      const noReason = await portsFor(json(403, { error: { code: "session.ended" } }));
      expect(await failureOf(noReason.ports.refresh("c"))).toMatchObject({
        reason: "body",
        status: 403,
      });

      const down = await portsFor(empty(503));
      expect(await failureOf(down.ports.refresh("credential-1"))).toMatchObject({
        reason: "status",
        status: 503,
      });
    });
  });

  describe("sign-out", () => {
    it("posts the credential and resolves for a 204", async () => {
      const { ports, sent } = await portsFor(empty(204));

      await expect(ports.signOut("credential-1")).resolves.toBeUndefined();
      expect(sent[0]?.url).toBe(`${signInOrigin}/v1/app-sessions/sign-out`);
      expect(JSON.parse(new TextDecoder().decode(sent[0]?.body))).toEqual({
        refreshCredential: "credential-1",
      });
    });

    it("throws for any other answer, a 401 included, which may be a refused signature", async () => {
      for (const status of [200, 302, 400, 401, 403, 500]) {
        const { ports } = await portsFor(empty(status));

        expect(await failureOf(ports.signOut("credential-1"))).toMatchObject({
          reason: "status",
          status,
        });
      }
    });
  });

  describe("failures", () => {
    it("throws when the request fails, without the credential in the error", async () => {
      const { ports } = await portsFor(async () => {
        throw new TypeError("fetch failed for credential-1");
      });

      const error = await failureOf(ports.refresh("credential-1"));

      expect(error).toMatchObject({ reason: "network", status: undefined });
      expect(error.message).not.toContain("credential-1");
    });

    it("stops reading a body once it goes over the limit", async () => {
      let pulled = 0;
      const { ports } = await portsFor(async () => {
        const endless = new ReadableStream<Uint8Array>({
          pull(controller) {
            pulled += 1;
            controller.enqueue(new Uint8Array(4096));
          },
        });
        return new Response(endless, { status: 200 });
      });

      expect(await failureOf(ports.refresh("credential-1"))).toMatchObject({
        reason: "body",
        status: 200,
      });
      expect(pulled * 4096).toBeLessThanOrEqual(cloudSignInBodyLimitBytes + 2 * 4096);
    });

    it("refuses a sign-in origin that isn't https", async () => {
      const key = await goldenSigningKey();
      const options = {
        product: "p",
        key,
        clock: { now: () => new Date(goldenTimeMs) },
        randomBytes: goldenRandomBytes,
        fetch,
      };
      expect(() =>
        cloudSignInPorts({ ...options, signInOrigin: "http://signin.example.com" }),
      ).toThrow(/https/);
      expect(() =>
        cloudSignInPorts({ ...options, signInOrigin: "https://signin.example.com/path" }),
      ).toThrow(/https/);
      expect(cloudSignInPorts({ ...options, signInOrigin }).now?.()).toBe(goldenTimeMs);
    });
  });

  describe("time limit", () => {
    const calls = [
      [
        "exchange",
        (ports: Awaited<ReturnType<typeof portsFor>>["ports"]) => ports.exchange("c", "s"),
      ],
      ["refresh", (ports: Awaited<ReturnType<typeof portsFor>>["ports"]) => ports.refresh("c")],
      ["signOut", (ports: Awaited<ReturnType<typeof portsFor>>["ports"]) => ports.signOut("c")],
    ] as const;

    for (const [name, call] of calls) {
      it(`${name} throws a timeout when Cloud never answers`, async () => {
        vi.useFakeTimers();
        let aborted = false;
        const { promise: reached, resolve: reach } = Promise.withResolvers<void>();
        // A Cloud that never answers and ignores the abort, so only the time limit ends the call.
        const { ports } = await portsFor(async (request) => {
          request.init.signal?.addEventListener("abort", () => {
            aborted = true;
          });
          reach();
          return new Promise<Response>(() => {});
        });
        let settled = false;
        const failure = failureOf(call(ports)).finally(() => {
          settled = true;
        });
        // Signing is real WebCrypto work, so the clock moves only once the request is out.
        await reached;

        await vi.advanceTimersByTimeAsync(cloudSignInTimeoutMs - 1);
        expect(settled).toBe(false);
        await vi.advanceTimersByTimeAsync(1);

        expect(await failure).toMatchObject({ reason: "timeout", status: undefined });
        expect(aborted).toBe(true);
      });
    }

    it("counts the body's reading toward the time limit", async () => {
      vi.useFakeTimers();
      const { promise: reached, resolve: reach } = Promise.withResolvers<void>();
      const { ports } = await portsFor(async () => {
        reach();
        return new Response(new ReadableStream(), { status: 200 });
      });
      const failure = failureOf(ports.refresh("credential-1"));
      await reached;

      await vi.advanceTimersByTimeAsync(cloudSignInTimeoutMs);

      expect(await failure).toMatchObject({ reason: "timeout" });
    });

    it("ends well within the time limit when a body it doesn't read never finishes cancelling", async () => {
      vi.useFakeTimers();
      let cancelled = false;
      const { ports } = await portsFor(async () => {
        const stuck = new ReadableStream<Uint8Array>({
          cancel: () => {
            cancelled = true;
            return new Promise<void>(() => {});
          },
        });
        return new Response(stuck, { status: 503 });
      });

      // The fake clock never moves, so the call ends on its own answer, not on the time limit.
      expect(await failureOf(ports.signOut("credential-1"))).toMatchObject({
        reason: "status",
        status: 503,
      });
      expect(cancelled).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("leaves no timer behind once Cloud answered", async () => {
      vi.useFakeTimers();
      const { ports } = await portsFor(empty(204));

      await ports.signOut("credential-1");

      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
