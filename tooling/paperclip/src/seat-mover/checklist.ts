import { projectedFull, projectedSessionPercent, type SessionTrend } from "./projection.ts";
import type { SeatMoverSettings } from "./settings.ts";

/**
 * The board's pre-move checklist (HAL-19354, a–g, with the board's audit
 * rules of 26 Nov), as code. A seat is a legal
 * target for an agent only when every item holds; `breaks` checks a whole
 * placement against the items that are about who sits together, so a batch is
 * never sent that leaves one of them broken. No I/O here.
 */

/** One seat's newest usage reading. */
export interface SeatReading {
  readonly sessionPercent: number;
  /** When the 5-hour window resets, as the reading reports it. */
  readonly sessionResetsAt: string | undefined;
  readonly weekPercent: number;
  readonly weekResetsAt: string | undefined;
  /** When the reading was taken. */
  readonly at: string;
}

/**
 * A connection's status: `connected`, an explicit other status such as
 * expired or revoked (`not-connected`), or none given (`unknown`).
 */
export type ConnectionState = "connected" | "not-connected" | "unknown";

/** One AI connection agents can sit on. */
export interface Seat {
  readonly connectionId: string;
  readonly grantId: string | undefined;
  /** The seat's name in the readings, such as `Noah`. */
  readonly name: string;
  /** `subscription` for a seat; `api_key` is the paid API. */
  readonly method: string;
  /** `undefined` when no usable reading exists: then the seat counts as full. */
  readonly reading: SeatReading | undefined;
  /** A run on this seat failed with `provider_quota` since its reading: it is full now. */
  readonly quotaHit: boolean;
  /** Runs are parked waiting for this seat: it is full now, whatever its reading says. */
  readonly waiting: boolean;
  /**
   * Nobody may sit on a `not-connected` seat. An `unknown` one takes nobody
   * new but moves nobody off, like a seat without a reading.
   */
  readonly connection: ConnectionState;
  /** The rate of its 5-hour use from its last two readings (HAL-21372), when known. */
  readonly trend?: SessionTrend | undefined;
  /** An agent already left it for its projected use since its reading: the projection moves nobody else. */
  readonly projectionHandled?: boolean | undefined;
}

/** One agent and where it sits. */
export interface AgentPlace {
  readonly id: string;
  readonly key: string;
  readonly name: string;
  readonly paused: boolean;
  /** The connection in `runtimeConfig.aiConnection`, or `undefined` for none. */
  readonly connectionId: string | undefined;
  /** It has never-started runs parked on its seat (pool wait or a `provider_quota` retry). */
  readonly parked: boolean;
  /** The mover moved it less than `moveCooldownMinutes` ago. */
  readonly recentlyMoved: boolean;
  /** When the mover moved it onto the seat it sits on now, if that was less than the cooldown ago. */
  readonly arrivedAt?: string | undefined;
}

/** Agent id → connection id. */
export type Placement = ReadonlyMap<string, string>;

/** Why a seat is not a legal target; the checklist item's letter comes first. */
export type TargetRefusal =
  | "a-week-stop"
  | "b-reviewer-seat"
  | "b-reviewer-company"
  | "c-heavy-limit"
  | "g-quiet-seat"
  | "d-admin"
  | "e-paid-api"
  | "f-session-stop"
  | "not-connected"
  | "connection-unknown"
  | "unread"
  | "same-seat";

const hourMs = 3_600_000;

export const isReviewer = (agent: AgentPlace, settings: SeatMoverSettings) =>
  settings.reviewers.includes(agent.key);

export const isHeavy = (agent: AgentPlace, settings: SeatMoverSettings) =>
  settings.heavy.includes(agent.key);

export const isFastBurner = (agent: AgentPlace, settings: SeatMoverSettings) =>
  settings.fastBurners.includes(agent.key);

/** Pinned agents (the seat starter and the timer agents) are never moved. */
export const isPinned = (agent: AgentPlace, settings: SeatMoverSettings) =>
  settings.pinned.includes(agent.key);

/** Whether a seat is board-excluded, by its name in the readings (any case) or its connection id. */
export const isExcluded = (seat: Seat, settings: SeatMoverSettings) =>
  settings.excludedSeats.some(
    (excluded) =>
      excluded === seat.connectionId ||
      excluded.trim().toLowerCase() === seat.name.trim().toLowerCase(),
  );

export const isPaidApi = (seat: Seat) => seat.method !== "subscription";

export const isResetFill = (seat: Seat, settings: SeatMoverSettings) =>
  settings.resetFill.includes(seat.name);

/** The seat's weekly reset is less than `resetSoonHours` away. */
export function weekResetsSoon(seat: Seat, settings: SeatMoverSettings, now: Date): boolean {
  const resetsAt = seat.reading?.weekResetsAt;
  if (resetsAt === undefined) {
    return false;
  }
  return Date.parse(resetsAt) - now.getTime() < settings.resetSoonHours * hourMs;
}

/**
 * Item a: whether `agent` may sit on the seat for its week. A reset-fill seat
 * takes anyone. Otherwise nobody sits at the hard stop (95%), and a reserve
 * seat (past the weekly stop, 88%) takes no fast burner unless its weekly
 * reset is less than a day away.
 */
export function weekAllows(
  seat: Seat,
  agent: AgentPlace,
  settings: SeatMoverSettings,
  now: Date,
): boolean {
  const week = seat.reading?.weekPercent;
  if (week === undefined) {
    return false;
  }
  if (isResetFill(seat, settings)) {
    return true;
  }
  if (week >= settings.weekHardStopPercent) {
    return false;
  }
  if (week < settings.weekMovePercent) {
    return true;
  }
  return !isFastBurner(agent, settings) || weekResetsSoon(seat, settings, now);
}

/**
 * Item a for a target: whether the seat may take `agent` for its week. A
 * reserve seat (past the weekly stop) keeps the slow agents already on it
 * (`weekAllows`) but takes nobody new unless it is a reset-fill seat or its
 * weekly reset is less than a day away. On 29 Nov at 08:06 CET the mover sent
 * a heavy agent to a seat at 93% of its week, against item a (target < 88%).
 */
export function weekAdmits(
  seat: Seat,
  agent: AgentPlace,
  settings: SeatMoverSettings,
  now: Date,
): boolean {
  const week = seat.reading?.weekPercent;
  if (week === undefined || !weekAllows(seat, agent, settings, now)) {
    return false;
  }
  return (
    week < settings.weekMovePercent ||
    isResetFill(seat, settings) ||
    weekResetsSoon(seat, settings, now)
  );
}

/** The agents on a seat in a placement, from the full list of agents. */
export function seatedOn(
  connectionId: string,
  placement: Placement,
  agents: readonly AgentPlace[],
): AgentPlace[] {
  return agents.filter((agent) => placement.get(agent.id) === connectionId);
}

/** Heavy agents that run (not paused) count against item c. */
const countsAsHeavy = (agent: AgentPlace, settings: SeatMoverSettings) =>
  isHeavy(agent, settings) && !agent.paused;

/**
 * Item g: a seat a pinned agent that runs sits on is the quiet seat. No heavy
 * agent that runs may sit there; reviewers already can't, because they sit
 * alone. A paused agent makes no seat quiet (HAL-21372).
 */
const isQuietSeat = (seated: readonly AgentPlace[], settings: SeatMoverSettings) =>
  seated.some((agent) => isPinned(agent, settings) && !agent.paused);

/** A reviewer that runs: only it keeps others off its seat (item b). A paused one doesn't (HAL-21372). */
export const isRunningReviewer = (agent: AgentPlace, settings: SeatMoverSettings) =>
  isReviewer(agent, settings) && !agent.paused;

export const breaksQuietSeat = (
  agent: AgentPlace,
  seated: readonly AgentPlace[],
  settings: SeatMoverSettings,
) => countsAsHeavy(agent, settings) && isQuietSeat(seated, settings);

/**
 * Item b as the board defined "alone" (26 Nov): a reviewer may share its seat
 * with light agents, but not with another reviewer, a heavy agent that runs,
 * or a pinned agent (whose seat is the quiet seat). A paused agent is no
 * company (HAL-21372).
 */
export const crowdsReviewer = (agent: AgentPlace, settings: SeatMoverSettings) =>
  !agent.paused &&
  (isReviewer(agent, settings) || isHeavy(agent, settings) || isPinned(agent, settings));

/** The 5-hour stop that applies to an agent: a reviewer's is lower (HAL-19202). */
export const sessionStopFor = (agent: AgentPlace, settings: SeatMoverSettings) =>
  isReviewer(agent, settings) ? settings.reviewerSessionMovePercent : settings.sessionMovePercent;

/**
 * Whether the mover moved the agent onto `seat` after the seat's reading was
 * taken (HAL-19695): the reading doesn't show its use yet, so it counts as an
 * arrival. Readings come only at :17 and :47, so the next pass, a minute
 * later, would otherwise fill the same seat again.
 */
export function arrivedSinceReading(agent: AgentPlace, seat: Seat): boolean {
  return (
    agent.arrivedAt !== undefined &&
    seat.reading !== undefined &&
    agent.connectionId === seat.connectionId &&
    Date.parse(agent.arrivedAt) > Date.parse(seat.reading.at)
  );
}

/**
 * Whether the seat stays below the agent's 5-hour stop with `arriving` agents
 * its reading doesn't show yet (sent to it this pass, or by the mover since
 * the reading) and this one: each arrival is counted at
 * `targetHeadroomPercent` of the window. Readings don't change within a pass,
 * so without this headroom a seat just under the stop takes agents and the
 * next reading moves them off again.
 *
 * The seat's use counts where its trend takes it by the next reading, not
 * only the reading: at 04:56 CET on 29 Nov a seat read 74% while two agents
 * burned ~31%/h on it, took one more and was at 92% 40 minutes later.
 *
 * The moving agent itself counts at its own burn until the next reading when
 * that is more than the headroom (finding 7, 29 Nov): Nora at ~84%/h fills a
 * fresh seat in about an hour, so a seat at 40% is no place for her.
 */
export function sessionHasRoom(
  seat: Seat & { readonly reading: SeatReading },
  agent: AgentPlace,
  settings: SeatMoverSettings,
  arriving: number,
  now: Date,
): boolean {
  const used = sessionUse(seat, now) + settings.targetHeadroomPercent * arriving;
  return used + arrivalUse(agent, settings) < sessionStopFor(agent, settings);
}

/** Readings come every 30 minutes; the next one shows what a moved agent burns. */
const burnHorizonMinutes = 30;

/** What a moved agent adds to a seat's 5-hour use before the next reading shows it. */
function arrivalUse(agent: AgentPlace, settings: SeatMoverSettings): number {
  const perHour = Object.hasOwn(settings.burnPerHour, agent.key)
    ? (settings.burnPerHour[agent.key] ?? 0)
    : 0;
  return Math.max(settings.targetHeadroomPercent, (perHour * burnHorizonMinutes) / 60);
}

/** The seat's 5-hour use now: its reading, or its projection when that is higher. */
function sessionUse(seat: Seat & { readonly reading: SeatReading }, now: Date): number {
  return Math.max(seat.reading.sessionPercent, projectedSessionPercent(seat, now) ?? 0);
}

/**
 * Why `seat` may not take `agent` in `placement`, or `undefined` when every
 * checklist item holds. The 5-hour stop is the agent's own, so a reviewer is
 * never placed where it would have to move again at once. `arriving` is how
 * many agents the seat's reading doesn't show yet (see `sessionHasRoom`). A
 * seat projected full before its next reading takes nobody (HAL-21372).
 *
 * `overflow` is for a reviewer on a full seat that no seat takes by the
 * checklist (HAL-21372): it may then sit below the general 5-hour stop and
 * with light or heavy company, but never on an excluded seat or with another
 * reviewer, since staying would put its runs on the paid API.
 */
export function targetRefusal(
  seat: Seat,
  agent: AgentPlace,
  placement: Placement,
  agents: readonly AgentPlace[],
  settings: SeatMoverSettings,
  now: Date,
  arriving = 0,
  overflow = false,
): TargetRefusal | undefined {
  if (placement.get(agent.id) === seat.connectionId) {
    return "same-seat";
  }
  const unusable = unusableRefusal(seat, settings);
  if (unusable !== undefined || seat.reading === undefined) {
    return unusable ?? "unread";
  }
  if (seat.quotaHit || seat.waiting || projectedFull(seat, now)) {
    return "f-session-stop";
  }
  const read = { ...seat, reading: seat.reading };
  const room = overflow
    ? sessionUse(read, now) + settings.targetHeadroomPercent * arriving <
      settings.sessionMovePercent
    : sessionHasRoom(read, agent, settings, arriving, now);
  if (!room) {
    return "f-session-stop";
  }
  if (!weekAdmits(seat, agent, settings, now)) {
    return "a-week-stop";
  }
  const others = seatedOn(seat.connectionId, placement, agents).filter(
    (other) => other.id !== agent.id,
  );
  return companyRefusal(agent, others, settings, overflow);
}

/** Items d and e and the seat's connection: whether anyone may sit on it at all. */
export function unusableRefusal(
  seat: Seat,
  settings: SeatMoverSettings,
): TargetRefusal | undefined {
  if (isExcluded(seat, settings)) {
    return "d-admin";
  }
  if (isPaidApi(seat)) {
    return "e-paid-api";
  }
  if (seat.connection === "not-connected") {
    return "not-connected";
  }
  if (seat.connection === "unknown") {
    return "connection-unknown";
  }
  return seat.grantId === undefined ? "unread" : undefined;
}

/**
 * Items b, c and g: whether `agent` may join the agents already on a seat.
 * Nobody joins a reviewer's seat; a reviewer joins only light agents, or
 * anyone but a reviewer in `overflow`.
 */
export function companyRefusal(
  agent: AgentPlace,
  others: readonly AgentPlace[],
  settings: SeatMoverSettings,
  overflow: boolean,
): TargetRefusal | undefined {
  if (others.some((other) => isRunningReviewer(other, settings))) {
    return "b-reviewer-seat";
  }
  const alone = isReviewer(agent, settings) && !overflow;
  if (alone && others.some((other) => crowdsReviewer(other, settings))) {
    return "b-reviewer-company";
  }
  const heavy = others.filter((other) => countsAsHeavy(other, settings)).length;
  if (countsAsHeavy(agent, settings) && heavy >= settings.maxHeavyPerSeat) {
    return "c-heavy-limit";
  }
  if (breaksQuietSeat(agent, others, settings) || pinnedJoinsHeavy(agent, others, settings)) {
    return "g-quiet-seat";
  }
  return undefined;
}

/** Item g the other way round: a pinned agent leaving a full seat takes its quiet seat along, so never to a running heavy agent. */
const pinnedJoinsHeavy = (
  agent: AgentPlace,
  others: readonly AgentPlace[],
  settings: SeatMoverSettings,
) =>
  isPinned(agent, settings) &&
  !agent.paused &&
  others.some((other) => countsAsHeavy(other, settings));

/** A rule a placement breaks on one seat. */
export interface Break {
  readonly connectionId: string;
  readonly rule:
    | "b-reviewer-not-alone"
    | "c-heavy-limit"
    | "d-admin"
    | "e-paid-api"
    | "g-quiet-seat";
}

/**
 * The checklist items a placement breaks on the given seats: a reviewer with
 * another reviewer, a heavy or a pinned agent, more heavy agents than allowed, anyone on an excluded seat or
 * on the paid API, a heavy agent on the quiet seat. (Items a and f are about
 * the seat's use, which a move doesn't change before the next reading;
 * `targetRefusal` covers them.)
 */
export function breaks(
  connectionIds: Iterable<string>,
  seats: ReadonlyMap<string, Seat>,
  placement: Placement,
  agents: readonly AgentPlace[],
  settings: SeatMoverSettings,
): Break[] {
  const found: Break[] = [];
  for (const connectionId of new Set(connectionIds)) {
    const seated = seatedOn(connectionId, placement, agents);
    if (seated.length === 0) {
      continue;
    }
    const seat = seats.get(connectionId);
    if (seat !== undefined && isExcluded(seat, settings)) {
      found.push({ connectionId, rule: "d-admin" });
    }
    if (seat !== undefined && isPaidApi(seat)) {
      found.push({ connectionId, rule: "e-paid-api" });
    }
    found.push(...companyBreaks(seated, settings).map((rule) => ({ connectionId, rule })));
  }
  return found;
}

/** Items b, c and g: what the agents on one seat break by sitting together. */
function companyBreaks(
  seated: readonly AgentPlace[],
  settings: SeatMoverSettings,
): Break["rule"][] {
  const found: Break["rule"][] = [];
  const crowd = seated.filter((agent) => crowdsReviewer(agent, settings));
  if (crowd.length > 1 && crowd.some((agent) => isReviewer(agent, settings))) {
    found.push("b-reviewer-not-alone");
  }
  const heavy = seated.filter((agent) => countsAsHeavy(agent, settings)).length;
  if (heavy > settings.maxHeavyPerSeat) {
    found.push("c-heavy-limit");
  }
  if (seated.some((agent) => breaksQuietSeat(agent, seated, settings))) {
    found.push("g-quiet-seat");
  }
  return found;
}
