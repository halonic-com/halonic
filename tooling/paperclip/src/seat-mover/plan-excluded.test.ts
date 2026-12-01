import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import type { Seat } from "./checklist.ts";
import { planMoves } from "./plan.ts";
import { agent, now, seat, settings } from "./seat-mover.test-helper.ts";

/** The board's own seats since 30 Nov (HAL-19354): nobody is ever sent there. */
const boardSeats = ["Admin", "Finance", "Noah", "Mara"];
const withBoardSeats = { ...settings, excludedSeats: boardSeats };

/** Empty, fresh copies of the board's seats: the best targets if they weren't excluded. */
const freshBoardSeats = (): Seat[] => boardSeats.map((name) => seat(name, 0, 0));

const targetsOf = (plan: ReturnType<typeof planMoves>) => plan.moves.map((move) => move.to.name);

/** Item d: an excluded seat is never a target, however much room it has. */
verifies("paperclip.seat-mover-checklist", () => {
  describe("board-excluded seats", () => {
    test("a reviewer, heavy and light agents leaving a full seat never go to Admin, Finance, Noah or Mara", () => {
      const seats = [seat("Full", 100, 40), seat("Open", 20, 30), ...freshBoardSeats()];
      const agents = [
        agent("julian", "Full"),
        agent("owen", "Full"),
        agent("maya", "Full"),
        agent("sofia", "Full"),
      ];
      const plan = planMoves(seats, agents, withBoardSeats, now);
      expect(targetsOf(plan).filter((name) => boardSeats.includes(name))).toEqual([]);
      expect(plan.moves.length + plan.stuck.length).toBe(agents.length);
    });

    test("with only the board's seats free, everyone stays and is listed as stuck", () => {
      const seats = [seat("Full", 100, 40), ...freshBoardSeats()];
      const agents = [agent("liam", "Full"), agent("mateo", "Full"), agent("maya", "Full")];
      const plan = planMoves(seats, agents, withBoardSeats, now);
      expect(plan.moves).toEqual([]);
      expect(plan.stuck.map((stuck) => stuck.agent.key).sort()).toEqual(["liam", "mateo", "maya"]);
    });

    test("a seat heading for 100% sends nobody to an excluded seat as a fallback move", () => {
      const hot = seat("Hot", 81, 30, {
        trend: {
          percentPerMinute: 18 / 25,
          nextReadingAt: new Date(now.getTime() + 25 * 60_000).toISOString(),
        },
      });
      const plan = planMoves(
        [hot, ...freshBoardSeats()],
        [agent("owen", "Hot")],
        withBoardSeats,
        now,
      );
      expect(plan.moves).toEqual([]);
    });

    test("an excluded seat matches by name in any case, and by connection id", () => {
      const seats = [seat("Full", 100, 40), seat("Finance", 0, 0), seat("Noah", 0, 0)];
      const lowerCase = { ...settings, excludedSeats: ["finance", "c-Noah"] };
      const plan = planMoves(seats, [agent("maya", "Full")], lowerCase, now);
      expect(plan.moves).toEqual([]);
    });

    test("an agent on an excluded seat moves off it", () => {
      const seats = [seat("Mara", 10, 10), seat("Open", 20, 30)];
      const plan = planMoves(seats, [agent("maya", "Mara")], withBoardSeats, now);
      expect(targetsOf(plan)).toEqual(["Open"]);
    });
  });
});
