import type { Seat, SeatReading } from "./checklist.ts";

/**
 * Where a seat's 5-hour use is heading (HAL-21372). A reviewer running six
 * reviews at once fills a whole 5-hour window in about an hour, so a seat at
 * 48% can be full before the next reading shows it. The pass keeps each
 * seat's last two readings; their rate says what the next reading will show,
 * and the mover acts on that before the seat hits its limit. No I/O here.
 */

/** A seat whose 5-hour use is projected at or past this before its next reading moves agents off. */
export const projectedStopPercent = 95;

const minuteMs = 60_000;
const windowMs = 5 * 60 * minuteMs;
/** Readings come at :17 and :47; used until two readings give the real gap. */
const defaultReadingGapMs = 30 * minuteMs;

/** One reading as the pass remembers it. */
export interface KeptReading {
  readonly at: string;
  readonly sessionPercent: number;
  readonly sessionResetsAt: string | undefined;
}

/** A seat's newest reading and the one before it, if they differ. */
export interface SeatHistory {
  readonly latest: KeptReading;
  readonly previous?: KeptReading | undefined;
}

/** The rate of a seat's 5-hour use and when its next reading is due. */
export interface SessionTrend {
  readonly percentPerMinute: number;
  readonly nextReadingAt: string;
}

const keep = (reading: SeatReading): KeptReading => ({
  at: reading.at,
  sessionPercent: reading.sessionPercent,
  sessionResetsAt: reading.sessionResetsAt,
});

/**
 * The history after this pass: a seat with a new reading shifts its last one
 * to `previous`; a seat without a reading is dropped.
 */
export function nextHistory(
  history: Readonly<Record<string, SeatHistory>>,
  seats: readonly Seat[],
): Record<string, SeatHistory> {
  const next: Record<string, SeatHistory> = {};
  for (const seat of seats) {
    if (seat.reading === undefined) {
      continue;
    }
    const kept = history[seat.connectionId];
    next[seat.connectionId] =
      kept === undefined || kept.latest.at === seat.reading.at
        ? (kept ?? { latest: keep(seat.reading) })
        : { latest: keep(seat.reading), previous: kept.latest };
  }
  return next;
}

/**
 * The rate from the two readings, or, when the 5-hour window started after
 * the one before (or there is none), from the window's start at 0%. A falling
 * use gives no trend.
 */
export function sessionTrend(history: SeatHistory | undefined): SessionTrend | undefined {
  if (history === undefined) {
    return undefined;
  }
  const { latest, previous } = history;
  const latestAt = Date.parse(latest.at);
  const from = trendStart(history);
  const minutes = from === undefined ? 0 : (latestAt - from.at) / minuteMs;
  if (from === undefined || minutes <= 0 || latest.sessionPercent < from.percent) {
    return undefined;
  }
  const gap = previous === undefined ? defaultReadingGapMs : latestAt - Date.parse(previous.at);
  return {
    percentPerMinute: (latest.sessionPercent - from.percent) / minutes,
    nextReadingAt: new Date(latestAt + Math.min(gap, defaultReadingGapMs)).toISOString(),
  };
}

/** Where the rate starts: the reading before, if it is in the same 5-hour window, else the window's start. */
function trendStart({
  latest,
  previous,
}: SeatHistory): { at: number; percent: number } | undefined {
  const windowStart =
    latest.sessionResetsAt === undefined
      ? undefined
      : Date.parse(latest.sessionResetsAt) - windowMs;
  if (
    previous !== undefined &&
    (windowStart === undefined || Date.parse(previous.at) >= windowStart)
  ) {
    return { at: Date.parse(previous.at), percent: previous.sessionPercent };
  }
  return windowStart === undefined ? undefined : { at: windowStart, percent: 0 };
}

/** The seats with each one's trend, from the pass's history. */
export function withTrends(
  seats: readonly Seat[],
  history: Readonly<Record<string, SeatHistory>>,
): Seat[] {
  return seats.map((seat) => {
    const trend = seat.reading === undefined ? undefined : sessionTrend(history[seat.connectionId]);
    return trend === undefined ? seat : { ...seat, trend };
  });
}

/**
 * The seat's 5-hour use projected to its next reading (or now, if that is
 * already past), or to the window's reset when that comes first; `undefined`
 * without a trend or when the window has already reset. A seat at 91% that
 * resets in 12 minutes still fills before then (29 Nov, 05:18 CET).
 */
export function projectedSessionPercent(seat: Seat, now: Date): number | undefined {
  const { reading, trend } = seat;
  if (reading === undefined || trend === undefined) {
    return undefined;
  }
  const resetsAt =
    reading.sessionResetsAt === undefined
      ? Number.POSITIVE_INFINITY
      : Date.parse(reading.sessionResetsAt);
  if (resetsAt <= now.getTime()) {
    return undefined;
  }
  const until = Math.min(Math.max(Date.parse(trend.nextReadingAt), now.getTime()), resetsAt);
  return (
    reading.sessionPercent + (trend.percentPerMinute * (until - Date.parse(reading.at))) / minuteMs
  );
}

/**
 * The seat's 5-hour use now: its reading, or the reading carried at its rate
 * up to now (not past a reset) when that is higher. On 29 Nov at 08:12 CET a
 * seat burning ~58% an hour stood at 94% while its last reading still showed
 * it below the 5-hour stop, so the mover saw no reason to move anyone.
 */
export function sessionPercentNow(seat: Seat, now: Date): number | undefined {
  const { reading, trend } = seat;
  if (reading === undefined) {
    return undefined;
  }
  const resetsAt =
    reading.sessionResetsAt === undefined
      ? Number.POSITIVE_INFINITY
      : Date.parse(reading.sessionResetsAt);
  if (trend === undefined || resetsAt <= now.getTime()) {
    return reading.sessionPercent;
  }
  const minutes =
    Math.max(0, Math.min(now.getTime(), resetsAt) - Date.parse(reading.at)) / minuteMs;
  return reading.sessionPercent + trend.percentPerMinute * minutes;
}

/** Whether the seat is projected at or past `projectedStopPercent` before its next reading. */
export const projectedFull = (seat: Seat, now: Date) =>
  (projectedSessionPercent(seat, now) ?? 0) >= projectedStopPercent;
