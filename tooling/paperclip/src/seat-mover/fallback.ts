import {
  type AgentPlace,
  companyRefusal,
  isReviewer,
  isRunningReviewer,
  type Placement,
  type Seat,
  seatedOn,
  type TargetRefusal,
  unusableRefusal,
  weekAdmits,
} from "./checklist.ts";
import { projectedSessionPercent } from "./projection.ts";
import type { SeatMoverSettings } from "./settings.ts";

/**
 * The fallback move (HAL-21372): an agent that must leave a full seat when no
 * seat passes the checklist (or, for a reviewer, the overflow rules). On 29 Nov
 * at 02:55 CET two agents sat on a seat at 81%, projected at 99% by the next
 * reading, and the mover found no legal target, so the server session moved
 * them by hand. When staying is projected at 95% or more (or the seat is full
 * or unusable), the fallback sends such an agent to the seat with the most
 * projected 5-hour room that passes every other checklist item, if that room
 * is more than staying gives. No I/O here.
 */

/** Past this, a seat's 5-hour window is used up: its runs go to the paid API. */
const fullPercent = 100;

/**
 * The seat's 5-hour use projected to its next reading (its last reading
 * without a trend), with `targetHeadroomPercent` for each of `arriving`
 * agents its reading doesn't show yet.
 */
export function projectedUse(
  seat: Seat,
  settings: SeatMoverSettings,
  now: Date,
  arriving: number,
): number {
  if (seat.reading === undefined) {
    return Number.POSITIVE_INFINITY;
  }
  const projected = projectedSessionPercent(seat, now) ?? seat.reading.sessionPercent;
  return projected + settings.targetHeadroomPercent * arriving;
}

/** What staying on the seat gives: a seat that is full or that nobody may use gives nothing. */
export function stayingUse(seat: Seat | undefined, settings: SeatMoverSettings, now: Date): number {
  if (seat === undefined || seat.quotaHit || seat.waiting) {
    return Number.POSITIVE_INFINITY;
  }
  if (unusableRefusal(seat, settings) !== undefined) {
    return Number.POSITIVE_INFINITY;
  }
  return projectedUse(seat, settings, now, 0);
}

/**
 * Why `seat` may not take `agent` as a fallback move, or `undefined` when it
 * may. Every checklist item holds except the 5-hour room (item f): the seat
 * only has to stay below 100% projected with this agent and `arriving` others,
 * and give more room than `staying`. A reviewer may sit with any company,
 * another reviewer too (HAL-21737): on 29 Nov at 08:20 CET Nora stayed on a
 * seat heading for 100% because the only seats with room had a reviewer.
 * Nobody else joins a reviewer's seat.
 */
export function fallbackRefusal(
  seat: Seat,
  agent: AgentPlace,
  placement: Placement,
  agents: readonly AgentPlace[],
  settings: SeatMoverSettings,
  now: Date,
  arriving: number,
  staying: number,
): TargetRefusal | undefined {
  if (placement.get(agent.id) === seat.connectionId) {
    return "same-seat";
  }
  const unusable = unusableRefusal(seat, settings);
  if (unusable !== undefined || seat.reading === undefined) {
    return unusable ?? "unread";
  }
  const use = projectedUse(seat, settings, now, arriving + 1);
  if (seat.quotaHit || seat.waiting || use >= fullPercent || use >= staying) {
    return "f-session-stop";
  }
  if (!weekAdmits(seat, agent, settings, now)) {
    return "a-week-stop";
  }
  const reviewer = isReviewer(agent, settings);
  const others = seatedOn(seat.connectionId, placement, agents).filter(
    (other) => other.id !== agent.id && !(reviewer && isRunningReviewer(other, settings)),
  );
  return companyRefusal(agent, others, settings, true);
}
