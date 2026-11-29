import type { Seat } from "./checklist.ts";

/**
 * For a reviewer, an empty seat first (it takes light company only when no
 * empty seat may take it). Then the seat with the fewest agents sent to it
 * since its reading (this pass or an earlier one, HAL-19695), the most 5-hour
 * room, the soonest weekly reset, the emptiest, and the name. Readings don't
 * change within a pass, so without the arrivals rule every agent leaving a
 * full seat would pick the same seat (HAL-19394).
 */
export function compareTargets(
  a: Seat,
  b: Seat,
  occupants: (seat: Seat) => number,
  arrivals: (seat: Seat) => number,
  preferEmpty: boolean,
): number {
  const occupied = (seat: Seat) => (preferEmpty && occupants(seat) > 0 ? 1 : 0);
  const empty = occupied(a) - occupied(b);
  if (empty !== 0) {
    return empty;
  }
  const sent = arrivals(a) - arrivals(b);
  if (sent !== 0) {
    return sent;
  }
  const session = (a.reading?.sessionPercent ?? 100) - (b.reading?.sessionPercent ?? 100);
  if (session !== 0) {
    return session;
  }
  const reset = resetMs(a) - resetMs(b);
  if (reset !== 0) {
    return reset;
  }
  const load = occupants(a) - occupants(b);
  return load !== 0 ? load : a.name.localeCompare(b.name);
}

function resetMs(seat: Seat): number {
  const resetsAt = seat.reading?.weekResetsAt;
  return resetsAt === undefined ? Number.POSITIVE_INFINITY : Date.parse(resetsAt);
}
