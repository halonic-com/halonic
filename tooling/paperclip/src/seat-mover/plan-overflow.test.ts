import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import { planMoves } from "./plan.ts";
import { agent, now, seat, settings } from "./seat-mover.test-helper.ts";

/** "Name → seat" for each move, for short assertions. */
const movesOf = (plan: ReturnType<typeof planMoves>) =>
  plan.moves.map((move) => `${move.agent.key} → ${move.to.name}`);

const withNora = {
  ...settings,
  reviewers: ["liam", "julian", "nora"],
  excludedSeats: ["Admin", "Board", "Mara"],
};

/** HAL-21372: a reviewer with no seat by the checklist doesn't stay on a full seat. */
verifies("paperclip.seat-mover-reviewer-overflow", () => {
  describe("a reviewer on a full seat with no free seat", () => {
    test("moves to the emptiest allowed seat, beside a heavy agent, and never to an excluded seat", () => {
      // 28 Nov, 20:53 CET: Nora alone on the Liam seat at 100%, no empty seat with room for a reviewer.
      const seats = [
        seat("Liam", 100, 40),
        seat("Kim", 65, 30),
        seat("Noah", 72, 30),
        seat("Admin", 0, 0),
        seat("Mara", 0, 0),
        seat("Board", 0, 0),
      ];
      const agents = [agent("nora", "Liam"), agent("elena", "Kim")];
      const plan = planMoves(seats, agents, withNora, now);
      expect(movesOf(plan)).toEqual(["nora → Kim"]);
      expect(plan.moves[0]?.overflow).toBe(true);
      expect(plan.refused).toEqual([]);
    });

    test("takes a seat the checklist allows when there is one", () => {
      const seats = [seat("Liam", 100, 40), seat("Kim", 40, 30), seat("Empty", 50, 30)];
      const agents = [agent("nora", "Liam"), agent("elena", "Kim")];
      const plan = planMoves(seats, agents, withNora, now);
      expect(movesOf(plan)).toEqual(["nora → Empty"]);
      expect(plan.moves[0]?.overflow).toBeUndefined();
    });

    test("never joins another reviewer: with only that seat left, it goes there only as a fallback move", () => {
      const seats = [seat("Liam", 100, 40), seat("Rev", 10, 30), seat("Admin", 0, 0)];
      const agents = [agent("nora", "Liam"), agent("julian", "Rev")];
      const plan = planMoves(seats, agents, withNora, now);
      expect(movesOf(plan)).toEqual(["nora → Rev"]);
      expect(plan.moves[0]?.overflow).toBeUndefined();
      expect(plan.moves[0]?.fallback).toBe(true);
    });

    test("past only its own 5-hour stop (70%), it waits for a checklist seat rather than take company", () => {
      const seats = [seat("Liam", 75, 40), seat("Kim", 50, 30)];
      const agents = [agent("nora", "Liam"), agent("elena", "Kim")];
      const plan = planMoves(seats, agents, withNora, now);
      expect(plan.moves).toEqual([]);
      expect(plan.stuck.map((stuck) => stuck.agent.key)).toEqual(["nora"]);
    });
  });
});
