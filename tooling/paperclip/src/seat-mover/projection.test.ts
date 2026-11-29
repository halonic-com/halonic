import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, test } from "vitest";
import { planMoves } from "./plan.ts";
import {
  nextHistory,
  projectedSessionPercent,
  type SeatHistory,
  sessionTrend,
  withTrends,
} from "./projection.ts";
import { agent, now, seat, settings } from "./seat-mover.test-helper.ts";

const minutes = (count: number) => new Date(now.getTime() + count * 60_000).toISOString();

/** A trend that adds `perReading` percent by the next reading, 30 minutes on. */
const rising = (perReading: number) => ({
  percentPerMinute: perReading / 30,
  nextReadingAt: minutes(30),
});

const withNora = { ...settings, reviewers: ["liam", "julian", "nora"] };

const movesOf = (plan: ReturnType<typeof planMoves>) =>
  plan.moves.map((move) => `${move.agent.key} → ${move.to.name} (${move.reason})`);

/** HAL-21372: the mover acts on where a seat's 5-hour use is heading. */
verifies("paperclip.seat-mover-projection", () => {
  describe("the trend of a seat's 5-hour use", () => {
    test("comes from the last two readings in the same window", () => {
      const history: SeatHistory = {
        latest: { at: minutes(0), sessionPercent: 54, sessionResetsAt: minutes(200) },
        previous: { at: minutes(-10), sessionPercent: 39, sessionResetsAt: minutes(200) },
      };
      const trend = sessionTrend(history);
      expect(trend?.percentPerMinute).toBeCloseTo(1.5);
      expect(trend?.nextReadingAt).toBe(minutes(10));
    });

    test("starts at the window's start when the reading before is from an earlier window", () => {
      // 29 Nov, 01:05 CET: 48% 28 minutes into a fresh window.
      const history: SeatHistory = {
        latest: { at: minutes(0), sessionPercent: 48, sessionResetsAt: minutes(300 - 28) },
        previous: { at: minutes(-30), sessionPercent: 90, sessionResetsAt: minutes(-28) },
      };
      expect(sessionTrend(history)?.percentPerMinute).toBeCloseTo(48 / 28);
    });

    test("is none for a falling use or a single reading with no reset time", () => {
      const falling: SeatHistory = {
        latest: { at: minutes(0), sessionPercent: 20, sessionResetsAt: undefined },
        previous: { at: minutes(-30), sessionPercent: 30, sessionResetsAt: undefined },
      };
      expect(sessionTrend(falling)).toBeUndefined();
      expect(
        sessionTrend({
          latest: { at: minutes(0), sessionPercent: 20, sessionResetsAt: undefined },
        }),
      ).toBeUndefined();
    });

    test("projects to the next reading, or to a 5-hour reset before it, and not past a reset", () => {
      const fast = seat("A", 48, 10, { trend: rising(50) });
      expect(projectedSessionPercent(fast, now)).toBeCloseTo(98);
      const resetting = seat("A", 48, 10, { trend: rising(50) });
      const soon = resetting.reading && { ...resetting.reading, sessionResetsAt: minutes(20) };
      expect(projectedSessionPercent({ ...resetting, reading: soon }, now)).toBeCloseTo(
        48 + 100 / 3,
      );
      const past = resetting.reading && { ...resetting.reading, sessionResetsAt: minutes(-1) };
      expect(projectedSessionPercent({ ...resetting, reading: past }, now)).toBeUndefined();
    });

    test("the history shifts on a new reading and keeps the same one otherwise", () => {
      const first = nextHistory({}, [seat("A", 10, 10)]);
      expect(nextHistory(first, [seat("A", 10, 10)])).toEqual(first);
      const later = seat("A", 30, 10);
      const reading = later.reading && { ...later.reading, at: minutes(30) };
      const second = nextHistory(first, [{ ...later, reading }]);
      expect(second["c-A"]?.previous).toEqual(first["c-A"]?.latest);
      const [withTrend] = withTrends([{ ...later, reading }], second);
      expect(withTrend?.trend?.percentPerMinute).toBeCloseTo(20 / 30);
    });
  });

  describe("moving on the projection", () => {
    test("a reviewer on a seat projected past 95% moves before the seat is full; light company stays", () => {
      // 29 Nov, 01:05 CET: six Nora runs at once took the Liam seat to 48% in 28 minutes.
      const seats = [
        seat("Liam", 48, 30, { trend: rising(50) }),
        seat("Empty", 10, 30),
        seat("Other", 20, 30),
      ];
      const agents = [agent("nora", "Liam"), agent("kim", "Liam"), agent("mara", "Other")];
      const plan = planMoves(seats, agents, withNora, now);
      expect(movesOf(plan)).toEqual(["nora → Empty (session-projected)"]);
    });

    test("a seat projected below 95% moves nobody", () => {
      const seats = [seat("Liam", 48, 30, { trend: rising(40) }), seat("Empty", 10, 30)];
      const plan = planMoves(seats, [agent("nora", "Liam")], withNora, now);
      expect(plan.moves).toEqual([]);
    });

    test("once an agent left the seat for its projection, the projection moves nobody else", () => {
      const seats = [
        seat("Liam", 48, 30, { trend: rising(50), projectionHandled: true }),
        seat("Empty", 10, 30),
      ];
      const plan = planMoves(seats, [agent("kim", "Liam")], withNora, now);
      expect(plan.moves).toEqual([]);
    });

    test("a seat projected full takes nobody, even with room now", () => {
      // 29 Nov, 01:55 CET: the Kim seat at 54% and rising 15% every 10 minutes.
      const seats = [
        seat("Full", 85, 30),
        seat("Kim", 54, 30, { trend: rising(45) }),
        seat("Calm", 60, 30),
      ];
      const plan = planMoves(seats, [agent("owen", "Full")], withNora, now);
      expect(movesOf(plan)).toEqual(["owen → Calm (session-stop)"]);
    });
  });
});
