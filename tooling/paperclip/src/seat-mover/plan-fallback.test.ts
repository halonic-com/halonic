import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import type { Seat } from "./checklist.ts";
import { planMoves } from "./plan.ts";
import { moveLine } from "./report.ts";
import { agent, now, seat, settings } from "./seat-mover.test-helper.ts";

/** "Name → seat" for each move, for short assertions. */
const movesOf = (plan: ReturnType<typeof planMoves>) =>
  plan.moves.map((move) => `${move.agent.key} → ${move.to.name}`);

const withExcluded = { ...settings, excludedSeats: ["Admin", "Board", "Mara"] };

/** A seat whose use is rising: at `session` now, at `projected` by its next reading in 25 minutes. */
function rising(name: string, session: number, projected: number, week = 30): Seat {
  return seat(name, session, week, {
    trend: {
      percentPerMinute: (projected - session) / 25,
      nextReadingAt: new Date(now.getTime() + 25 * 60_000).toISOString(),
    },
  });
}

/** HAL-21372: an agent on a seat heading for full leaves even when no seat passes the checklist. */
verifies("paperclip.seat-mover-fallback", () => {
  describe("every seat full by the checklist", () => {
    test("agents on a seat projected at 99% move to the seats with the most projected room", () => {
      // 29 Nov, 02:55 CET: a seat at 81%, projected ~99% by the next reading.
      const seats = [
        rising("Hot", 81, 99),
        seat("Kim", 74, 30),
        seat("Liam", 76, 30),
        seat("Admin", 0, 0),
        seat("Mara", 0, 0),
        seat("Board", 0, 0),
      ];
      const agents = [agent("owen", "Hot"), agent("noah", "Hot")];
      const plan = planMoves(seats, agents, withExcluded, now);
      // Kim takes Owen (84%), then Liam has more room than Kim with Owen counted (86% < 94%).
      expect(movesOf(plan)).toEqual(["owen → Kim", "noah → Liam"]);
      expect(plan.moves.every((move) => move.fallback === true)).toBe(true);
      expect(plan.stuck).toEqual([]);
      expect(plan.refused).toEqual([]);
    });

    test("the log line names it a fallback move", () => {
      const seats = [rising("Hot", 81, 99), seat("Kim", 74, 30)];
      const plan = planMoves(seats, [agent("noah", "Hot")], settings, now);
      const bySeat = new Map(seats.map((one) => [one.connectionId, one]));
      const [move] = plan.moves;
      expect(move === undefined ? "" : moveLine(move, bySeat)).toContain("Fallback move");
    });

    test("a seat not heading for full keeps its agent until a checklist seat frees up", () => {
      const seats = [seat("Hot", 85, 30), seat("Kim", 74, 30)];
      const plan = planMoves(seats, [agent("noah", "Hot")], settings, now);
      expect(plan.moves).toEqual([]);
      expect(plan.stuck.map((stuck) => stuck.agent.key)).toEqual(["noah"]);
    });

    test("never to an excluded seat, and not to a seat with less room than staying", () => {
      const seats = [rising("Hot", 81, 96), rising("Kim", 88, 98), seat("Admin", 0, 0)];
      const plan = planMoves(seats, [agent("noah", "Hot")], withExcluded, now);
      expect(plan.moves).toEqual([]);
      expect(plan.stuck.map((stuck) => stuck.agent.key)).toEqual(["noah"]);
    });

    test("the other checklist items still hold: no heavy agent on the quiet seat", () => {
      const timers = { ...settings, pinned: ["pip"] };
      const seats = [rising("Hot", 81, 99), seat("Quiet", 70, 30), seat("Kim", 76, 30)];
      const agents = [agent("owen", "Hot"), agent("pip", "Quiet")];
      const plan = planMoves(seats, agents, timers, now);
      expect(movesOf(plan)).toEqual(["owen → Kim"]);
    });
  });

  describe("a reviewer when every seat breaks the rules (HAL-21737)", () => {
    const withNora = {
      ...settings,
      reviewers: ["liam", "julian", "nora"],
      excludedSeats: ["Admin", "Board", "Mara"],
    };

    test("moves beside another reviewer, to the seat with the most projected room", () => {
      // 29 Nov, 08:20 CET: Nora on a seat heading for 100%, every seat with room has a reviewer.
      const seats = [
        rising("Hot", 81, 99),
        seat("Rev", 40, 30),
        seat("Busy", 60, 30),
        seat("Admin", 0, 0),
        seat("Board", 0, 0),
        seat("Mara", 0, 0),
      ];
      const agents = [agent("nora", "Hot"), agent("liam", "Rev"), agent("julian", "Busy")];
      const plan = planMoves(seats, agents, withNora, now);
      expect(movesOf(plan)).toEqual(["nora → Rev"]);
      expect(plan.moves[0]?.fallback).toBe(true);
      expect(plan.stuck).toEqual([]);
      expect(plan.refused).toEqual([]);
    });

    test("a light agent still never joins a reviewer's seat", () => {
      const seats = [rising("Hot", 81, 99), seat("Rev", 40, 30), seat("Admin", 0, 0)];
      const agents = [agent("kim", "Hot"), agent("liam", "Rev")];
      const plan = planMoves(seats, agents, withNora, now);
      expect(plan.moves).toEqual([]);
      expect(plan.stuck.map((stuck) => stuck.agent.key)).toEqual(["kim"]);
    });
  });
});

/** HAL-21372: a paused or pinned agent doesn't make a seat taken, and a paused one is no company. */
verifies("paperclip.seat-mover-idle-company", () => {
  describe("paused and pinned agents", () => {
    test("a reviewer counts a seat with only a paused agent on it as empty", () => {
      const seats = [seat("Rev", 75, 30), seat("Idle", 10, 30), seat("Empty", 30, 30)];
      const agents = [agent("liam", "Rev"), agent("kim", "Idle", { paused: true })];
      expect(movesOf(planMoves(seats, agents, settings, now))).toEqual(["liam → Idle"]);
    });

    test("a paused pinned agent makes no seat quiet: a heavy agent may join it", () => {
      const timers = { ...settings, pinned: ["pip"] };
      const seats = [seat("A", 85, 30), seat("Quiet", 5, 30)];
      const agents = [agent("tomas", "A"), agent("pip", "Quiet", { paused: true })];
      expect(movesOf(planMoves(seats, agents, timers, now))).toEqual(["tomas → Quiet"]);
    });

    test("a light agent counts a seat with only a pinned agent as the emptier one", () => {
      const seats = [seat("Full", 85, 30), seat("Busy", 20, 30), seat("Timer", 20, 30)];
      const agents = [agent("kim", "Full"), agent("nina", "Busy"), agent("pip", "Timer")];
      expect(movesOf(planMoves(seats, agents, settings, now))).toEqual(["kim → Timer"]);
    });
  });
});
