import type { RunSummary } from "@halonicjs/events";
import type { Coordination, RunExecutor, RunStore } from "@halonicjs/ports";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import type { Server } from "./api.ts";
import type { ManyUserPorts } from "./many-users-api.ts";
import { memoryRunOwnership } from "./memory-run-ownership.test-helper.ts";
import type { NoticeFacts } from "./notice-runs.ts";
import { ids, StubSessionVerifier } from "./stub-session-verifier.test-helper.ts";
import {
  FakeCoordination,
  FakePasswordHasher,
  TestClock,
  testServer,
  unusedPort,
} from "./test-server.ts";

const host = "halonic.acme.example";

/** A run of the workspace; the test clock's now is 2026-11-12T10:00Z. */
function run(id: string, fields: Partial<RunSummary> = {}): RunSummary {
  return {
    id,
    hubId: "acme",
    workflowId: "digest",
    kind: "run",
    status: "failed",
    parentRunId: null,
    startedAt: "2026-11-10T06:00:00.000Z",
    endedAt: "2026-11-10T06:01:00.000Z",
    cost: 1,
    reason: "error",
    trigger: { routineId: "acme/morning" },
    approvals: [],
    ...fields,
  } as unknown as RunSummary;
}

const facts: NoticeFacts = {
  routineName: (key) => (key === "acme/morning" ? "Morning digest" : undefined),
  workflowName: (hubId, workflowId) =>
    hubId === "acme" && workflowId === "digest" ? "Digest" : undefined,
  monthlyBudget: 50,
  currency: "EUR",
};

function storeOf(runs: readonly RunSummary[], lists: unknown[] = []) {
  return {
    list: async (filter?: { startedSince?: string }) => {
      lists.push(filter);
      return runs.filter(
        (one) => filter?.startedSince === undefined || one.startedAt >= filter.startedSince,
      );
    },
    get: async () => null,
  } as unknown as Pick<RunStore, "list" | "get">;
}

function setup(
  runs: readonly RunSummary[],
  options: { noticeFacts?: () => Promise<NoticeFacts>; passwordHash?: string } = {},
) {
  const lists: unknown[] = [];
  const logged: unknown[] = [];
  const clock = new TestClock();
  const server = testServer({
    passwordHash: options.passwordHash ?? null,
    clock,
    runs: unusedPort("the executor") as RunExecutor,
    runStore: storeOf(runs, lists),
    errorLog: { record: (error) => logged.push(error) },
    workspace: {
      describe: async () => ({ name: "Acme", sample: false, folder: "acme", home: null }),
      noticeFacts: options.noticeFacts ?? (async () => facts),
    },
    passwordHasher: new FakePasswordHasher(),
    coordination: new FakeCoordination(clock) as unknown as Coordination,
    config: { allowedHosts: [host], maxBodyBytes: 4096 },
  });
  return { server, lists, logged };
}

function get(server: Server, name = "localhost", headers: Record<string, string> = {}) {
  return server.handle(
    new Request(`https://${name}/api/notice-runs`, { headers: { host: name, ...headers } }),
  );
}

describe("the notices list", () => {
  verifies("server.notice-runs", () => {
    it("lists the routine runs that failed or finished and the budget stops, with their names", async () => {
      const failed = run("failed");
      const fixed = run("fixed", {
        status: "completed",
        reason: null,
        startedAt: "2026-11-11T06:00:00.000Z",
      });
      const budget = run("budget", {
        trigger: null,
        reason: "budget",
        startedAt: "2026-11-09T06:00:00.000Z",
      } as Partial<RunSummary>);
      const byHand = run("by-hand", { trigger: null } as Partial<RunSummary>);
      const test = run("test", { kind: "test" } as Partial<RunSummary>);
      const step = run("step", { parentRunId: "failed" });
      const running = run("running", { status: "running", endedAt: null });
      const { server, lists } = setup([failed, fixed, budget, byHand, test, step, running]);
      const body = await (await get(server)).json();
      expect(body).toEqual({
        runs: [fixed, failed, budget],
        names: {
          routines: { "acme/morning": "Morning digest" },
          workflows: { "acme/digest": "Digest" },
        },
        budget: { monthly: 50, currency: "EUR", monthSpent: 6 },
      });
      // Back to whichever reaches further: the month's start or 31 days.
      expect(lists).toEqual([{ startedSince: "2026-10-12T10:00:00.000Z" }]);
    });

    it("sums the whole month's spend, also of runs it doesn't list, and only this month's", async () => {
      const lastMonth = run("october", {
        startedAt: "2026-10-30T06:00:00.000Z",
        endedAt: "2026-10-30T06:01:00.000Z",
        cost: 40,
      });
      const busy = run("busy", {
        status: "completed",
        trigger: null,
        cost: 30,
      } as Partial<RunSummary>);
      const failed = run("failed", { cost: 25 });
      const { server } = setup([lastMonth, busy, failed]);
      const body = (await (await get(server)).json()) as { runs: RunSummary[]; budget: unknown };
      expect(body.runs.map((one) => one.id)).toEqual(["failed", "october"]);
      expect(body.budget).toEqual({ monthly: 50, currency: "EUR", monthSpent: 55 });
    });

    it("answers at most 500 runs and says it left some out", async () => {
      const many = Array.from({ length: 600 }, (_, i) => run(`r${String(i).padStart(3, "0")}`));
      const body = (await (await get(setup(many).server)).json()) as Record<string, unknown>;
      expect((body["runs"] as unknown[]).length).toBe(500);
      expect(body["truncated"]).toBe(true);
      const few = (await (await get(setup(many.slice(0, 500)).server)).json()) as object;
      expect("truncated" in few).toBe(false);
    });

    it("still lists the runs when the names can't be read, and logs why", async () => {
      const broken = new Error("workspace.yaml is not valid YAML");
      const { server, logged } = setup([run("failed")], {
        noticeFacts: async () => {
          throw broken;
        },
      });
      const body = await (await get(server)).json();
      expect(body).toEqual({
        runs: [run("failed")],
        names: { routines: {}, workflows: {} },
        budget: { monthSpent: 1 },
      });
      expect(logged).toEqual([broken]);
    });

    it("needs a sign-in, a known Host and GET, and reads nothing before them", async () => {
      const { server, lists } = setup([run("failed")], { passwordHash: "hash:correct horse" });
      expect((await get(server, host)).status).toBe(401);
      expect((await get(server, "evil.example")).status).toBe(421);
      expect(lists).toEqual([]);
      const open = setup([run("failed")]);
      for (const method of ["POST", "DELETE"]) {
        const other = await open.server.handle(
          new Request("https://localhost/api/notice-runs", {
            method,
            headers: { host: "localhost" },
          }),
        );
        expect(other.status).toBe(404);
      }
      expect(open.lists).toEqual([]);
    });

    it("lists only the principal's own runs and names, and the scope's whole spend", async () => {
      const alices = run("alices");
      const bobs = run("bobs", {
        workflowId: "payroll",
        trigger: { routineId: "acme/payroll" },
        cost: 4,
      } as Partial<RunSummary>);
      const ownership = memoryRunOwnership({
        alices: { startedBy: ids.alice, visibility: "organisation" },
        bobs: { startedBy: ids.bob, visibility: "organisation" },
      });
      const everyName: NoticeFacts = {
        ...facts,
        routineName: (key) => (key === "acme/payroll" ? "Payroll" : facts.routineName(key)),
        workflowName: (_hubId, workflowId) => (workflowId === "payroll" ? "Payroll" : "Digest"),
      };
      const scope = `o/${ids.acme}`;
      const manyUsers: ManyUserPorts = {
        verifier: new StubSessionVerifier({
          "alice-token": { aud: "app", sub: ids.alice, scope, role: "member" },
        }),
        cookieName: "acme-session",
        scopedRuns: () => ({
          runs: unusedPort("the executor"),
          runStore: storeOf([alices, bobs]),
          ownership,
        }),
      };
      const server = testServer({
        passwordHash: null,
        runs: unusedPort("the unscoped runs"),
        runStore: unusedPort("the unscoped run store"),
        workspace: {
          describe: async () => ({ name: "Acme", sample: false, folder: "acme", home: null }),
          noticeFacts: async () => everyName,
        },
        config: { allowedHosts: [host], maxBodyBytes: 4096 },
        manyUsers,
      });
      expect((await get(server, host)).status).toBe(401);
      const body = await (await get(server, host, { authorization: "Bearer alice-token" })).json();
      expect(body).toEqual({
        runs: [alices],
        names: {
          routines: { "acme/morning": "Morning digest" },
          workflows: { "acme/digest": "Digest" },
        },
        budget: { monthly: 50, currency: "EUR", monthSpent: 5 },
      });
    });
  });
});
