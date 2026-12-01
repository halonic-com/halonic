/** The fake Paperclip and the pass dependencies the seat-mover pass tests share. */
import type { SeatApi } from "./api.ts";
import type { AgentRow, SeatMoverMemory } from "./pass.ts";
import type { SeatResets } from "./reset.ts";
import type { ParkedRun, QuotaFailure } from "./runs.ts";
import { defaultSeatMoverSettings, type SeatMoverSettings } from "./settings.ts";

export const now = new Date("2026-11-26T10:00:00.000Z");
export const readAt = "2026-11-26T09:47:00.000Z";

/** Seat name → [5h %, week %]. */
export type Usage = Record<string, [number, number]>;

export const heartbeat = { enabled: true, intervalSec: 3600, maxConcurrentRuns: 6 };

export function row(key: string, seat: string, status = "idle"): AgentRow {
  return {
    id: `a-${key}`,
    name: key[0]?.toUpperCase() + key.slice(1),
    urlKey: key,
    status,
    runtimeConfig: {
      heartbeat,
      aiConnection: {
        mode: "delegated",
        method: "subscription",
        provider: "anthropic",
        connectionId: `c-${seat}`,
        grantId: `g-${seat}`,
      },
    },
  };
}

/** A fake Paperclip: connections, seat readings, agents' configs, and every write it was sent. */
export function world(usage: Usage, agents: AgentRow[], options: { dropHeartbeat?: boolean } = {}) {
  const configs = new Map(
    agents.map((agent) => [agent.id, structuredClone(agent.runtimeConfig ?? {})]),
  );
  const writes: string[] = [];
  const api: SeatApi = {
    connections: async () => ({
      connections: Object.keys(usage).map((name) => ({
        id: `c-${name}`,
        grantId: `g-${name}`,
        method: "subscription",
        status: "connected",
      })),
    }),
    seatReadings: async () => ({
      data: {
        seats: Object.entries(usage).map(([name, [session, week]]) => ({
          name,
          connectionId: `c-${name}`,
          reading: {
            at: readAt,
            error: null,
            usage: {
              session: { percent: session, resets: null },
              week: { percent: week, resets: "Nov 30, 8pm (UTC)" },
            },
          },
        })),
      },
    }),
    agent: async (agentId) => ({
      id: agentId,
      runtimeConfig: structuredClone(configs.get(agentId) ?? {}),
    }),
    setRuntimeConfig: async (agentId, runtimeConfig) => {
      const sent = structuredClone(runtimeConfig);
      const connectionId = (sent["aiConnection"] as { connectionId: string }).connectionId;
      writes.push(`move ${agentId} ${connectionId}`);
      if (options.dropHeartbeat === true && writes.length === 1) {
        delete sent["heartbeat"];
      }
      configs.set(agentId, sent);
    },
    cancelRun: async (runId) => {
      writes.push(`cancel ${runId}`);
    },
    recoveryActionFor: async (_issueId, runId) => `hold-${runId}`,
    resolveRecovery: async (issueId, body) => {
      writes.push(`resolve ${issueId} ${body["actionId"]} ${body["sourceIssueStatus"]}`);
    },
  };
  return { api, configs, writes };
}

export function deps(
  fake: ReturnType<typeof world>,
  agents: AgentRow[],
  options: {
    settings?: Partial<SeatMoverSettings>;
    parked?: ParkedRun[];
    quota?: QuotaFailure[];
    resets?: SeatResets;
    memory?: { value: SeatMoverMemory };
  } = {},
) {
  const comments: string[] = [];
  const wakes: string[] = [];
  const memory = options.memory ?? { value: {} };
  return {
    comments,
    wakes,
    memory,
    deps: {
      companyId: "co",
      now,
      settings: {
        ...defaultSeatMoverSettings,
        logTask: "HAL-16116",
        boardTask: "HAL-9",
        ...options.settings,
      },
      api: fake.api,
      runs: {
        parked: async () => options.parked ?? [],
        quotaFailuresSince: async () => options.quota ?? [],
      },
      agents: async () => agents,
      resets: async () => options.resets ?? {},
      issueStatus: async () => "in_progress",
      wake: async (issueId: string) => {
        wakes.push(issueId);
      },
      comment: async (task: string, body: string) => {
        comments.push(`${task}: ${body}`);
      },
      memory: {
        get: async () => memory.value,
        set: async (value: SeatMoverMemory) => {
          memory.value = value;
        },
      },
      log: () => undefined,
      logError: () => undefined,
    },
  };
}
