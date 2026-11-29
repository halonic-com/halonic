import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import type { Seat } from "./checklist.ts";
import { planMoves } from "./plan.ts";
import { agent, now, seat, settings } from "./seat-mover.test-helper.ts";

/** "Name → seat" for each move, for short assertions. */
const movesOf = (plan: ReturnType<typeof planMoves>) =>
  plan.moves.map((move) => `${move.agent.key} → ${move.to.name}`);

const minutes = (count: number) => new Date(now.getTime() + count * 60_000).toISOString();

const morning = { ...settings, heavy: ["ravi", "owen", "iris", "noah"], fastBurners: [] };

/** A seat read `readAgo` minutes ago at `session`, rising `perHour`, next reading in `nextIn` minutes. */
function rising(name: string, session: number, perHour: number, readAgo: number, nextIn: number) {
  const base = seat(name, session, 20);
  const reading = base.reading && { ...base.reading, at: minutes(-readAgo) };
  const trend = { percentPerMinute: perHour / 60, nextReadingAt: minutes(nextIn) };
  return { ...base, reading, trend } satisfies Seat;
}

/** The board supervisor's audit of 29 Nov, 08:10 CET (HAL-19354). */
verifies("paperclip.seat-mover-checklist", () => {
  describe("the morning of 29 Nov", () => {
    test("a seat past its 5-hour stop by its rate since the reading moves agents off (finding 4)", () => {
      // Read at 72% 19 minutes ago, rising 30% an hour: about 81% now, 87% at its next reading.
      const seats = [rising("Elena", 72, 30, 19, 11), seat("Spare", 10, 20)];
      const plan = planMoves(seats, [agent("ravi", "Elena")], morning, now);
      expect(movesOf(plan)).toEqual(["ravi → Spare"]);
      expect(plan.moves[0]?.reason).toBe("session-stop");
    });

    test("a seat whose rate keeps it below the stop until now moves nobody", () => {
      const seats = [rising("Elena", 60, 30, 19, 11), seat("Spare", 10, 20)];
      expect(movesOf(planMoves(seats, [agent("ravi", "Elena")], morning, now))).toEqual([]);
    });

    test("a seat past the weekly stop takes no moving agent, slow or not (finding 5)", () => {
      // Owen left a seat with three heavy agents for one at 93% of its week.
      const seats = [seat("Maya", 6, 14), seat("Mateo", 0, 93)];
      const agents = [agent("iris", "Maya"), agent("noah", "Maya"), agent("owen", "Maya")];
      const plan = planMoves(seats, agents, morning, now);
      expect(movesOf(plan)).toEqual([]);
      expect(plan.stuck.map((entry) => entry.agent.key)).toEqual(["owen"]);
    });

    test("a slow agent already on a reserve seat stays, and a seat whose week resets soon takes one", () => {
      const soon = seat("Soon", 0, 93, { weekResetsAt: minutes(600) });
      const seats = [seat("Maya", 6, 14), seat("Mateo", 10, 93), soon];
      const agents = [
        agent("iris", "Maya"),
        agent("noah", "Maya"),
        agent("owen", "Maya"),
        agent("kim", "Mateo"),
      ];
      expect(movesOf(planMoves(seats, agents, morning, now))).toEqual(["owen → Soon"]);
    });

    test("the weekly hard stop moves the timer agents too, together, never to a heavy agent (09:29 CET)", () => {
      // Nora left the Owen seat at 95% of its week; the timer agents stayed 10+ minutes.
      const timers = { ...morning, reviewers: ["nora"], pinned: ["merger", "checker", "monitor"] };
      const seats = [
        seat("Owen", 32, 95),
        seat("Tomas", 0, 43),
        seat("Heavy", 0, 20),
        seat("Light", 5, 10),
        seat("Noah", 24, 10),
      ];
      const agents = [
        agent("nora", "Owen"),
        agent("merger", "Owen"),
        agent("checker", "Owen"),
        agent("monitor", "Owen"),
        agent("ravi", "Heavy"),
        agent("sofia", "Light"),
        agent("maya", "Noah"),
      ];
      const plan = planMoves(seats, agents, timers, now);
      expect(movesOf(plan)).toEqual([
        "nora → Tomas",
        "checker → Light",
        "merger → Light",
        "monitor → Light",
      ]);
      expect(plan.refused).toEqual([]);
    });

    test("a fast-burning reviewer takes only a seat with room for its own burn (finding 7)", () => {
      // Nora at ~84%/h adds ~42% before the next reading: a seat at 40% would pass her stop.
      const reviewers = { ...morning, reviewers: ["nora"], burnPerHour: { nora: 84 } };
      const seats = [seat("Owen", 85, 20), seat("Nina", 40, 20), seat("Fresh", 20, 30)];
      const agents = [agent("nora", "Owen"), agent("sofia", "Fresh")];
      expect(movesOf(planMoves(seats, agents, reviewers, now))).toEqual(["nora → Fresh"]);
      const slow = { ...reviewers, burnPerHour: {} };
      expect(movesOf(planMoves(seats, agents, slow, now))).toEqual(["nora → Nina"]);
    });
  });
});
