import type {
  CloudAppSession,
  CloudSignInPorts,
  CodeExchangeOutcome,
  RefreshOutcome,
} from "@halonicjs/host-server";
import { type SigningKey, signRequest } from "@halonicjs/host-signed-request";
import type { Clock, RandomBytes } from "@halonicjs/std";

// Web APIs only (`fetch`, `AbortController`, streams) and no Worker bindings or `env`, so this
// file can move to a host package unchanged once a many-user server runs outside Workers.

/** Cloud's three app-session calls on the sign-in host (`control-plane.app-session-routes`). */
export const appSessionPaths = {
  exchange: "/v1/app-sessions/exchange",
  refresh: "/v1/app-sessions/refresh",
  signOut: "/v1/app-sessions/sign-out",
} as const;

/** How long Cloud has to answer a call, body included, before the call throws. */
export const cloudSignInTimeoutMs = 10_000;

/** The most bytes of an answer's body that are read; a longer body makes the call throw. */
export const cloudSignInBodyLimitBytes = 16 * 1024;

/**
 * Why a call to Cloud's sign-in host gave no usable answer: no answer within the time limit,
 * the request failed, an answer the call doesn't expect, or a body that is too long or isn't
 * the call's JSON.
 */
export type CloudSignInFailure = "timeout" | "network" | "status" | "body";

/**
 * A call to Cloud's sign-in host that gave no usable answer. It carries the path, the reason and
 * the status, never the body, the request or anything it held, so it is safe to log.
 */
export class CloudSignInUnavailable extends Error {
  override readonly name = "CloudSignInUnavailable";
  readonly path: string;
  readonly reason: CloudSignInFailure;
  readonly status: number | undefined;

  constructor(path: string, reason: CloudSignInFailure, status?: number) {
    super(
      `Cloud sign-in: ${path} gave no usable answer (${reason}${status === undefined ? "" : ` ${status}`}).`,
    );
    this.path = path;
    this.reason = reason;
    this.status = status;
  }
}

/**
 * Waits `ms` milliseconds, or until `signal` aborts.
 *
 * @throws `signal.reason` when `signal` aborts first
 */
export type Wait = (ms: number, signal: AbortSignal) => Promise<void>;

/** The real wait, on the platform's timers. */
export const timerWait: Wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });

/** What the sign-in calls need. Every value comes from the deployment's config. */
export interface CloudSignInPortsOptions {
  /** Cloud's sign-in origin, such as `https://signin.example.com`; `https` only. */
  readonly signInOrigin: string;
  /** The product the deployment key belongs to. */
  readonly product: string;
  readonly key: SigningKey;
  readonly clock: Clock;
  /** The nonce source: `crypto.getRandomValues` in the Worker, fixed bytes in tests. */
  readonly randomBytes: RandomBytes;
  readonly fetch: typeof fetch;
  /** The time limit's timer; {@link timerWait} by default. */
  readonly wait?: Wait;
}

/**
 * The deployment's side of Cloud's app sessions: exchange, refresh and sign-out, each a `POST`
 * signed with the deployment key in the `deployment-to-cloud` direction, sent once, never
 * following a redirect (one is an answer it doesn't expect) and given {@link cloudSignInTimeoutMs} to answer. A call that gets no
 * usable answer throws {@link CloudSignInUnavailable}.
 *
 * @throws if `signInOrigin` isn't an `https` origin
 */
export function cloudSignInPorts(options: CloudSignInPortsOptions): CloudSignInPorts {
  const origin = new URL(options.signInOrigin);
  if (origin.protocol !== "https:" || origin.origin !== options.signInOrigin.replace(/\/$/, "")) {
    throw new Error("Cloud sign-in: the sign-in origin must be an https origin.");
  }
  const call = signedCall(options, origin.origin);
  return {
    signInOrigin: origin.origin,
    product: options.product,
    now: () => options.clock.now().getTime(),
    exchange: (code, state) => call(appSessionPaths.exchange, { code, state }, exchangeOutcome),
    refresh: (refreshCredential) =>
      call(appSessionPaths.refresh, { refreshCredential }, refreshOutcome),
    signOut: (refreshCredential) =>
      call(appSessionPaths.signOut, { refreshCredential }, signOutOutcome),
  };
}

/** An answer as a call reads it: its status, and its body as JSON, read only when asked for. */
interface Answer {
  readonly path: string;
  readonly status: number;
  json(): Promise<unknown>;
}

function exchangeOutcome(answer: Answer): Promise<CodeExchangeOutcome> | CodeExchangeOutcome {
  if (answer.status === 200) return sessionFrom(answer).then((session) => ({ ok: true, session }));
  if (answer.status === 400) {
    return answer.json().then((body) => ({ ok: false, refusal: errorOf(answer, body).code }));
  }
  throw unexpected(answer);
}

function refreshOutcome(answer: Answer): Promise<RefreshOutcome> | RefreshOutcome {
  if (answer.status === 200) return sessionFrom(answer).then((session) => ({ ok: true, session }));
  if (answer.status === 401) return { ok: false, ended: null };
  if (answer.status === 403) {
    return answer.json().then((body) => {
      const error = errorOf(answer, body);
      if (error.code !== "session.ended" || typeof error.reason !== "string") {
        throw new CloudSignInUnavailable(answer.path, "body", answer.status);
      }
      return { ok: false, ended: error.reason };
    });
  }
  throw unexpected(answer);
}

function signOutOutcome(answer: Answer): void {
  // A 401 is also Cloud's answer to a refused signature, which leaves the session alive at Cloud,
  // so it throws and the route logs it; the route clears the cookies either way.
  if (answer.status !== 204) throw unexpected(answer);
}

/**
 * Makes the calls: signs the body, posts it and hands the answer to `outcome`, all within the
 * time limit. Only the bytes `outcome` asks for are read.
 */
function signedCall(options: CloudSignInPortsOptions, origin: string) {
  const wait = options.wait ?? timerWait;
  return async <T>(
    path: string,
    payload: Record<string, string>,
    outcome: (answer: Answer) => Promise<T> | T,
  ): Promise<T> => {
    const url = new URL(path, origin).href;
    const body = new TextEncoder().encode(JSON.stringify(payload));
    const headers = await signRequest(
      { direction: "deployment-to-cloud", method: "POST", url, body, product: options.product },
      { key: options.key, clock: options.clock, randomBytes: options.randomBytes },
    );

    const request = new AbortController();
    const timer = new AbortController();
    let timedOut = false;
    // Rejects once the time is up, so a fetch or a body that ignores the abort still ends.
    const timeUp = new Promise<never>((_, reject) => {
      wait(cloudSignInTimeoutMs, timer.signal).then(
        () => {
          timedOut = true;
          request.abort();
          reject(new CloudSignInUnavailable(path, "timeout"));
        },
        () => {},
      );
    });
    timeUp.catch(() => {});

    try {
      const response = await Promise.race([
        options.fetch(url, {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body,
          // workerd refuses "error"; a 3xx is an answer no call expects, so it throws `status`.
          redirect: "manual",
          signal: request.signal,
        }),
        timeUp,
      ]);
      let read = false;
      const answer: Answer = {
        path,
        status: response.status,
        json: () => {
          read = true;
          return Promise.race([jsonBody(path, response), timeUp]);
        },
      };
      try {
        return await Promise.race([outcome(answer), timeUp]);
      } finally {
        // Not awaited: a body whose cancel never settles mustn't hold the call past its answer.
        if (!read) void cancelBody(response);
      }
    } catch (error) {
      if (error instanceof CloudSignInUnavailable) throw error;
      throw new CloudSignInUnavailable(path, timedOut ? "timeout" : "network");
    } finally {
      timer.abort();
    }
  };
}

/** Reads the body as JSON, at most {@link cloudSignInBodyLimitBytes}, stopping once it goes over. */
async function jsonBody(path: string, response: Response): Promise<unknown> {
  const tooLong = () => new CloudSignInUnavailable(path, "body", response.status);
  if (response.body === null) throw tooLong();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > cloudSignInBodyLimitBytes) {
      await reader.cancel().catch(() => {});
      throw tooLong();
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes));
  } catch {
    throw tooLong();
  }
}

/** Lets go of a body nobody reads. The status already arrived, so a failed cancel changes nothing. */
async function cancelBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // Nothing to do: the answer is already decided.
  }
}

/** The session in a 200 answer, as the routes keep it. */
async function sessionFrom(answer: Answer): Promise<CloudAppSession> {
  const body = await answer.json();
  const invalid = () => new CloudSignInUnavailable(answer.path, "body", answer.status);
  const cloudSession = isRecord(body) ? body["session"] : undefined;
  if (!isRecord(body) || !isRecord(cloudSession)) throw invalid();
  const { token, tokenExpiresAt, refreshCredential } = body;
  const sessionEndsAt = timeOf(cloudSession["expiresAt"]);
  const tokenEndsAt = timeOf(tokenExpiresAt);
  if (
    typeof token !== "string" ||
    token === "" ||
    typeof refreshCredential !== "string" ||
    refreshCredential === "" ||
    tokenEndsAt === undefined ||
    sessionEndsAt === undefined
  ) {
    throw invalid();
  }
  return { token, tokenEndsAt, refreshCredential, sessionEndsAt };
}

/** The `{ error: { code, reason? } }` of a refusal. */
function errorOf(answer: Answer, body: unknown): { code: string; reason?: unknown } {
  const error = isRecord(body) ? body["error"] : undefined;
  if (!isRecord(error) || typeof error["code"] !== "string") {
    throw new CloudSignInUnavailable(answer.path, "body", answer.status);
  }
  return { code: error["code"], reason: error["reason"] };
}

function unexpected(answer: Answer): CloudSignInUnavailable {
  return new CloudSignInUnavailable(answer.path, "status", answer.status);
}

function timeOf(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
