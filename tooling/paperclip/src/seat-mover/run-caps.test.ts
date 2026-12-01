import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import type { SeatApi } from "./api.ts";
import type { Seat } from "./checklist.ts";
import type { SeatMoverDeps, SeatMoverMemory } from "./pass.ts";
import { type CapAgent, planRunCaps, runCapStep, setRunCap } from "./run-caps.ts";
import { now, seat, settings } from "./seat-mover.test-helper.ts";
import { capRanges, readSeatMoverSettings, type SeatMoverSettings } from "./settings.ts";

const withCaps: SeatMoverSettings = {
  ...settings,
  runCapMode: "act",
  runCaps: { tomas: { min: 4, max: 8 } },
};

function builder(cap: number | undefined, seatName = "Fresh", key = "tomas"): CapAgent {
  return { id: `a-${key}`, key, name: key, connectionId: `c-${seatName}`, cap };
}

function seatsOf(...list: Seat[]): Map<string, Seat> {
  return new Map(list.map((one) => [one.connectionId, one]));
}

const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

/** A fake Paperclip holding one agent's runtimeConfig, with every write it was sent. */
function fakeApi(cap: number) {
  const aiConnection = { mode: "delegated", connectionId: "c-Fresh" };
  let config: Record<string, unknown> = {
    aiConnection,
    heartbeat: { enabled: true, intervalSec: 3600, maxConcurrentRuns: cap },
  };
  const writes: Record<string, unknown>[] = [];
  const api: SeatApi = {
    connections: async () => ({}),
    seatReadings: async () => ({}),
    agent: async (id) => ({ id, runtimeConfig: structuredClone(config) }),
    setRuntimeConfig: async (_id, runtimeConfig) => {
      writes.push(structuredClone(runtimeConfig));
      config = structuredClone(runtimeConfig);
    },
    cancelRun: async () => undefined,
    recoveryActionFor: async () => undefined,
    resolveRecovery: async () => undefined,
  };
  return { api, writes, setConfig: (next: Record<string, unknown>) => (config = next) };
}

function stepDeps(api: SeatApi, runCapSettings: SeatMoverSettings) {
  const memory: { value: SeatMoverMemory } = { value: {} };
  const comments: string[] = [];
  const deps: SeatMoverDeps = {
    companyId: "co",
    now,
    settings: runCapSettings,
    api,
    runs: { parked: async () => [], quotaFailuresSince: async () => [] },
    agents: async () => [],
    resets: async () => ({}),
    issueStatus: async () => undefined,
    wake: async () => undefined,
    comment: async (task, body) => {
      comments.push(`${task}: ${body}`);
    },
    memory: {
      get: async () => memory.value,
      set: async (value) => {
        memory.value = value;
      },
    },
    log: () => undefined,
    logError: () => undefined,
  };
  return { deps, memory, comments };
}

verifies("paperclip.seat-mover-run-caps", () => {
  describe("planning run caps", () => {
    test("raises a cap by one on a seat with room", () => {
      const changes = planRunCaps([builder(5)], seatsOf(seat("Fresh", 20, 30)), withCaps, {}, now);
      expect(changes).toEqual([
        expect.objectContaining({ agentId: "a-tomas", from: 5, to: 6, reason: "room" }),
      ]);
    });

    test("raises at most twice an hour", () => {
      const memory = { capRaisedAt: { "a-tomas": [minutesAgo(50), minutesAgo(10)] } };
      const fresh = seatsOf(seat("Fresh", 20, 30));
      expect(planRunCaps([builder(6)], fresh, withCaps, memory, now)).toEqual([]);
      const older = { capRaisedAt: { "a-tomas": [minutesAgo(70), minutesAgo(10)] } };
      expect(planRunCaps([builder(6)], fresh, withCaps, older, now)).toHaveLength(1);
    });

    test("never raises past the top of the range", () => {
      expect(planRunCaps([builder(8)], seatsOf(seat("Fresh", 0, 0)), withCaps, {}, now)).toEqual(
        [],
      );
    });

    test("doesn't raise on a seat past the raise line or the weekly stop", () => {
      expect(planRunCaps([builder(5)], seatsOf(seat("Fresh", 60, 30)), withCaps, {}, now)).toEqual(
        [],
      );
      expect(planRunCaps([builder(5)], seatsOf(seat("Fresh", 20, 90)), withCaps, {}, now)).toEqual(
        [],
      );
    });

    test("never raises on a board-excluded or paid-API seat, but still lowers there", () => {
      const excluded = { ...withCaps, excludedSeats: ["fresh"] };
      const fresh = seatsOf(seat("Fresh", 20, 30));
      expect(planRunCaps([builder(5)], fresh, excluded, {}, now)).toEqual([]);
      const paid = seatsOf(seat("Fresh", 20, 30, { method: "api_key" }));
      expect(planRunCaps([builder(5)], paid, withCaps, {}, now)).toEqual([]);
      const full = seatsOf(seat("Fresh", 85, 30, { method: "api_key" }));
      expect(planRunCaps([builder(7)], full, withCaps, {}, now)).toEqual([
        expect.objectContaining({ from: 7, to: 4, reason: "seat-full" }),
      ]);
    });

    test("never raises a cap below the range on a board-excluded or paid-API seat", () => {
      const excluded = { ...withCaps, excludedSeats: ["fresh"] };
      const fresh = seatsOf(seat("Fresh", 20, 30));
      expect(planRunCaps([builder(2)], fresh, excluded, {}, now)).toEqual([]);
      const paid = seatsOf(seat("Fresh", 20, 30, { method: "api_key" }));
      expect(planRunCaps([builder(2)], paid, withCaps, {}, now)).toEqual([]);
      expect(planRunCaps([builder(10)], paid, withCaps, {}, now)).toEqual([
        expect.objectContaining({ from: 10, to: 8, reason: "out-of-range" }),
      ]);
    });

    test("drops to the bottom of the range at once when the seat is full", () => {
      const full = planRunCaps([builder(7)], seatsOf(seat("Fresh", 85, 30)), withCaps, {}, now);
      expect(full).toEqual([expect.objectContaining({ from: 7, to: 4, reason: "seat-full" })]);
      const quota = seatsOf(seat("Fresh", 30, 30, { quotaHit: true }));
      expect(planRunCaps([builder(7)], quota, withCaps, {}, now)).toEqual([
        expect.objectContaining({ to: 4, reason: "seat-full" }),
      ]);
    });

    test("drops the cap when the seat's projected use passes the stop before its next reading", () => {
      // Read at 60% 13 minutes ago, rising 2% a minute: 94% by the next reading.
      const filling = seat("Fresh", 60, 30, {
        reading: {
          sessionPercent: 60,
          sessionResetsAt: undefined,
          weekPercent: 30,
          weekResetsAt: undefined,
          at: minutesAgo(13),
        },
        trend: { percentPerMinute: 2, nextReadingAt: minutesAgo(-17) },
      });
      expect(planRunCaps([builder(6)], seatsOf(filling), withCaps, {}, now)).toEqual([
        expect.objectContaining({ to: 4, reason: "seat-full" }),
      ]);
    });

    test("brings a cap outside the board's range back into it", () => {
      const mid = seatsOf(seat("Fresh", 60, 30));
      expect(planRunCaps([builder(10)], mid, withCaps, {}, now)).toEqual([
        expect.objectContaining({ from: 10, to: 8, reason: "out-of-range" }),
      ]);
      expect(planRunCaps([builder(2)], mid, withCaps, {}, now)).toEqual([
        expect.objectContaining({ from: 2, to: 4, reason: "out-of-range" }),
      ]);
    });

    test("never touches an agent without a range, without a cap, or moving this pass", () => {
      const fresh = seatsOf(seat("Fresh", 0, 0));
      expect(planRunCaps([builder(5, "Fresh", "liam")], fresh, withCaps, {}, now)).toEqual([]);
      expect(planRunCaps([builder(undefined)], fresh, withCaps, {}, now)).toEqual([]);
      expect(planRunCaps([builder(5)], fresh, withCaps, {}, now, new Set(["a-tomas"]))).toEqual([]);
    });

    test("leaves an agent on a seat without a reading alone", () => {
      const unread = seatsOf(seat("Fresh", 0, 0, { reading: undefined }));
      expect(planRunCaps([builder(9)], unread, withCaps, {}, now)).toEqual([]);
    });
  });

  describe("setting a run cap", () => {
    test("sends the whole runtimeConfig with only maxConcurrentRuns changed", async () => {
      const fake = fakeApi(5);
      const change = { agentId: "a-tomas", name: "tomas", seatName: "Fresh", from: 5, to: 6 };
      const sent = await setRunCap(fake.api, { ...change, reason: "room", sessionPercent: 20 });
      expect(sent).toBe(true);
      expect(fake.writes).toEqual([
        {
          aiConnection: { mode: "delegated", connectionId: "c-Fresh" },
          heartbeat: { enabled: true, intervalSec: 3600, maxConcurrentRuns: 6 },
        },
      ]);
    });

    test("leaves a cap someone changed since the read", async () => {
      const fake = fakeApi(7);
      const change = { agentId: "a-tomas", name: "tomas", seatName: "Fresh", from: 5, to: 6 };
      expect(await setRunCap(fake.api, { ...change, reason: "room", sessionPercent: 20 })).toBe(
        false,
      );
      expect(fake.writes).toEqual([]);
    });
  });

  describe("the step in a pass", () => {
    const fresh = seatsOf(seat("Fresh", 20, 30));

    test("off, or without ranges, changes nothing", async () => {
      const fake = fakeApi(5);
      const off = stepDeps(fake.api, { ...withCaps, runCapMode: "off" });
      expect(await runCapStep(off.deps, [builder(5)], fresh, new Set())).toEqual([]);
      const none = stepDeps(fake.api, { ...withCaps, runCaps: {} });
      expect(await runCapStep(none.deps, [builder(5)], fresh, new Set())).toEqual([]);
      expect(fake.writes).toEqual([]);
    });

    test("shadow comments the plan once and sets nothing", async () => {
      const fake = fakeApi(5);
      const shadow = stepDeps(fake.api, { ...withCaps, runCapMode: "shadow" });
      await runCapStep(shadow.deps, [builder(5)], fresh, new Set());
      await runCapStep(shadow.deps, [builder(5)], fresh, new Set());
      expect(fake.writes).toEqual([]);
      expect(shadow.comments).toEqual([
        expect.stringContaining(
          "HAL-1: Seat mover (shadow) would set run caps:\n- tomas: run cap 5 → 6",
        ),
      ]);
    });

    test("act sets the cap, comments it and counts the raise", async () => {
      const fake = fakeApi(5);
      const act = stepDeps(fake.api, withCaps);
      await runCapStep(act.deps, [builder(5)], fresh, new Set());
      expect(fake.writes).toHaveLength(1);
      expect(act.comments).toEqual([expect.stringContaining("Seat mover set run caps:")]);
      expect(act.memory.value.capRaisedAt).toEqual({ "a-tomas": [now.toISOString()] });
    });
  });

  describe("run-cap settings", () => {
    test("reads key=min-max entries and skips the ones it can't use", () => {
      const ranges = capRanges([
        " Tomas = 4-8 ",
        "elena=2 - 6",
        "x=8-4",
        "y=0-3",
        "z=3-21",
        "w",
        5,
      ]);
      expect(ranges).toEqual({ tomas: { min: 4, max: 8 }, elena: { min: 2, max: 6 } });
    });

    test("is off with no ranges by default", () => {
      const read = readSeatMoverSettings({});
      expect(read.runCapMode).toBe("off");
      expect(read.runCaps).toEqual({});
      const set = readSeatMoverSettings({
        seatMover: { runCapMode: "shadow", runCaps: ["tomas=4-8"] },
      });
      expect(set.runCapMode).toBe("shadow");
      expect(set.runCaps).toEqual({ tomas: { min: 4, max: 8 } });
    });
  });
});
