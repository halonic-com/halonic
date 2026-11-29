import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import type { Seat } from "./checklist.ts";
import { agentPlaces } from "./pass.ts";
import { planMoves } from "./plan.ts";
import { agent, now, seat, settings } from "./seat-mover.test-helper.ts";

/** "Name → seat" for each move, for short assertions. */
const movesOf = (plan: ReturnType<typeof planMoves>) =>
  plan.moves.map((move) => `${move.agent.key} → ${move.to.name}`);

const minutes = (count: number) => new Date(now.getTime() + count * 60_000).toISOString();

const night = {
  ...settings,
  reviewers: ["liam", "julian", "nora"],
  heavy: [...settings.heavy, "noah"],
};

/** A seat at `session` that two agents fill at ~31%/h, with its next reading and 5-hour reset. */
function burning(name: string, session: number, nextIn: number, resetIn: number): Seat {
  const base = seat(name, session, 80);
  const reading = base.reading && { ...base.reading, sessionResetsAt: minutes(resetIn) };
  return {
    ...base,
    reading,
    trend: { percentPerMinute: 31 / 60, nextReadingAt: minutes(nextIn) },
  };
}

/** The board supervisor's audit of the night of 28-29 Nov (HAL-19354). */
verifies("paperclip.seat-mover-checklist", () => {
  describe("the night of 28-29 Nov", () => {
    test("a seat whose reading has room but whose trend fills it takes nobody (04:56 CET)", () => {
      // Noah left a reviewer's seat for the Iris seat at 74%, with Priya burning it at ~31%/h.
      const lowHeadroom = { ...night, targetHeadroomPercent: 5 };
      const seats = [seat("Ravi", 10, 70), burning("Iris", 74, 21, 93)];
      const agents = [agent("liam", "Ravi"), agent("noah", "Ravi"), agent("priya", "Iris")];
      const plan = planMoves(seats, agents, lowHeadroom, now);
      expect(movesOf(plan)).toEqual([]);
      expect(plan.stuck.map((entry) => entry.agent.key)).toContain("noah");
    });

    test("agents on a seat that fills before its reset leave by the fallback (05:18 CET)", () => {
      // 91% at the reading, ~31%/h, reset in 11 minutes: ~97% before the reset.
      const seats = [burning("Iris", 91, 30, 11), seat("Spare", 82, 30)];
      const agents = [agent("noah", "Iris"), agent("priya", "Iris")];
      const plan = planMoves(seats, agents, night, now);
      expect(movesOf(plan)).toEqual(["noah → Spare"]);
      expect(plan.moves[0]?.fallback).toBe(true);
    });

    test("a paused agent beside a reviewer is never moved, from its agent row (05:26 CET)", () => {
      const rows = [
        { id: "a-leo", name: "Leo", urlKey: "leo", status: "paused", runtimeConfig: on("Liam") },
        { id: "a-nora", name: "Nora", urlKey: "nora", status: "idle", runtimeConfig: on("Liam") },
      ];
      const agents = agentPlaces(rows, [], now);
      const seats = [seat("Liam", 100, 39), seat("Family", 2, 78)];
      const plan = planMoves(seats, agents, { ...night, heavy: [...night.heavy, "leo"] }, now);
      expect(plan.moves.map((move) => move.agent.key)).not.toContain("leo");
    });
  });
});

function on(seatName: string) {
  return { aiConnection: { mode: "delegated", connectionId: `c-${seatName}` } };
}
