import type { RunExecutor, RunStore } from "@halonicjs/ports";
import type { PlacedRoutine } from "@halonicjs/routines";
import type { Server, TrustDecision } from "./api.ts";
import type { RunUpdateFrame } from "./engine-api.ts";
import { createEngineServer } from "./engine-server.ts";
import { TestClock } from "./test-server.ts";

/** A launch token as the shell makes one: 43 base64url characters. */
export const engineToken = "acme-launch-token-0123456789-abcdefghijklmno";

/** The port the test engine pretends to listen on. */
export const enginePort = 41234;

/** The headers of a request the engine lets through. */
export const passing = {
  host: `127.0.0.1:${enginePort}`,
  authorization: `Bearer ${engineToken}`,
} as const;

/** A routine of the `acme` hub, with any field replaced. */
export function placedRoutine(
  overrides: Record<string, unknown> = {},
  hub: string | null = "acme",
): PlacedRoutine {
  return {
    hub,
    routine: {
      version: 1,
      id: "digest",
      name: "Morning digest",
      enabled: true,
      trigger: { schedule: "0 8 * * *" },
      run: { workflow: "send-digest", input: { at: "{{trigger.at}}" } },
      overlap: "skip",
      catchUp: "last",
      ...overrides,
    },
  } as unknown as PlacedRoutine;
}

/** What the test engine's fakes were asked. */
export interface EngineCalls {
  readonly started: unknown[];
  /** The listeners following the run-updates feed now. */
  readonly following: Set<(update: RunUpdateFrame) => void>;
  readonly listed: number[];
  readonly logged: unknown[];
  /** The chat turns that reached the model, and the settings the address check was asked about. */
  readonly chatTurns: unknown[];
  readonly settingsAsked: unknown[];
}

/** An engine server over fakes: the routines given, trusted unless `trust` says otherwise. */
export function testEngine(
  options: {
    routines?: PlacedRoutine[];
    trust?: TrustDecision;
    startFails?: unknown;
    listFails?: Error;
    maxBodyBytes?: number;
    /** Whether the address check lets a turn's settings through; it does unless this says otherwise. */
    settingsAllowed?: boolean;
    chatTurnFails?: Error;
    /** Makes a turn's model call wait until its `signal` aborts, as a slow model would. */
    chatTurnWaits?: boolean;
  } = {},
): { server: Server; calls: EngineCalls } {
  const calls: EngineCalls = {
    started: [],
    following: new Set(),
    listed: [],
    logged: [],
    chatTurns: [],
    settingsAsked: [],
  };
  const start = async (request: unknown) => {
    calls.started.push(request);
    if (options.startFails !== undefined) throw options.startFails;
    return { id: "run_1", status: "running" };
  };
  const chatTurn = async (request: { signal?: AbortSignal }) => {
    calls.chatTurns.push(request);
    if (options.chatTurnFails !== undefined) throw options.chatTurnFails;
    if (options.chatTurnWaits === true) await abortOf(request.signal);
    return { message: { role: "assistant", content: "Hello from acme." } };
  };
  const runs = { start, startAgent: start, chatTurn } as unknown as RunExecutor;
  const runStore = {
    list: async () => [],
    get: async () => null,
  } as unknown as Pick<RunStore, "list" | "get">;
  const server = createEngineServer({
    launchToken: engineToken,
    port: () => enginePort,
    maxBodyBytes: options.maxBodyBytes ?? 64 * 1024,
    ports: {
      runs,
      runStore,
      trust: { check: async () => options.trust ?? { state: "trusted", message: "Trusted." } },
      errorLog: { record: (error) => calls.logged.push(error) },
      modelSettings: {
        allows: async (_hubId, settings) => {
          calls.settingsAsked.push(settings);
          return options.settingsAllowed ?? true;
        },
      },
      clock: new TestClock(),
      routines: {
        list: async () => {
          calls.listed.push(1);
          if (options.listFails !== undefined) throw options.listFails;
          return options.routines ?? [];
        },
        timeZone: "UTC",
      },
      runUpdates: {
        follow(listener) {
          calls.following.add(listener);
          return () => calls.following.delete(listener);
        },
      },
    },
  });
  return { server, calls };
}

/** Rejects once `signal` aborts, with its reason; never settles without one. */
function abortOf(signal: AbortSignal | undefined): Promise<never> {
  return new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

/**
 * Sends one request to the test engine; a POST carries `body` as JSON unless `type` says otherwise.
 * `signal` stands for the connection: the Node listener aborts it when the caller hangs up.
 */
export function sendTo(
  server: Server,
  method: string,
  path: string,
  options: {
    headers?: Record<string, string>;
    body?: string;
    type?: string;
    signal?: AbortSignal;
  } = {},
): Promise<Response> {
  const headers = new Headers(options.headers ?? passing);
  if (method === "POST") headers.set("content-type", options.type ?? "application/json");
  const init: RequestInit =
    method === "POST" ? { method, headers, body: options.body ?? "{}" } : { headers };
  if (options.signal !== undefined) init.signal = options.signal;
  return server.handle(new Request(`http://127.0.0.1:${enginePort}${path}`, init));
}
