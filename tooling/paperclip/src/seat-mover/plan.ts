import {
  type AgentPlace,
  arrivedSinceReading,
  type Break,
  breaks,
  breaksQuietSeat,
  crowdsReviewer,
  isExcluded,
  isFastBurner,
  isHeavy,
  isPaidApi,
  isPinned,
  isReviewer,
  isRunningReviewer,
  type Placement,
  type Seat,
  seatedOn,
  sessionStopFor,
  targetRefusal,
  weekAllows,
} from "./checklist.ts";
import { fallbackRefusal, projectedUse, stayingUse } from "./fallback.ts";
import { projectedFull, projectedStopPercent, sessionPercentNow } from "./projection.ts";
import type { SeatMoverSettings } from "./settings.ts";
import { compareTargets } from "./targets.ts";

/**
 * Which agents leave their seat this pass, and where to (HAL-19354). Every
 * target passes the whole checklist (checklist.ts) against the placement as
 * the batch leaves it, and the finished batch is checked once more: a batch
 * that would leave a break is not sent at all. Agents and seats are taken in
 * a fixed order, so the same state always gives the same plan. No I/O here.
 */

/** Why an agent leaves its seat. */
export type MoveReason =
  | "d-admin"
  | "e-paid-api"
  | "not-connected"
  | "quota-hit"
  | "parked"
  | "session-stop"
  | "session-projected"
  | "week-stop"
  | "b-reviewer-seat"
  | "b-reviewers-share"
  | "b-reviewer-not-alone"
  | "c-heavy-limit"
  | "g-quiet-seat";

export interface Move {
  readonly agent: AgentPlace;
  readonly from: string | undefined;
  readonly to: Seat;
  readonly reason: MoveReason;
  /** A reviewer leaving a full seat for one only the overflow rules allow (HAL-21372). */
  readonly overflow?: boolean;
  /** An agent leaving a full seat when no seat passes the checklist or the overflow rules (HAL-21372). */
  readonly fallback?: boolean;
}

/** An agent that should move but no seat may take: it stays, and the board hears of it once. */
export interface Stuck {
  readonly agent: AgentPlace;
  readonly from: string | undefined;
  readonly reason: MoveReason;
}

export interface SeatPlan {
  readonly moves: readonly Move[];
  readonly stuck: readonly Stuck[];
  /** Non-empty only if the batch would have left a break; then `moves` is empty. */
  readonly refused: readonly Break[];
}

/**
 * Reasons about who sits together, not about the seat being full or unusable.
 * An agent the mover moved lately doesn't move again for one of these (the
 * board's audit rule 6): only when it is parked or its seat is full.
 */
const companyReasons: ReadonlySet<MoveReason> = new Set<MoveReason>([
  "b-reviewer-seat",
  "b-reviewers-share",
  "b-reviewer-not-alone",
  "c-heavy-limit",
  "g-quiet-seat",
]);

/** The fixed order: by url key. */
const byKey = (a: AgentPlace, b: AgentPlace) => a.key.localeCompare(b.key);

/** Usage and placement reasons to leave the seat the agent is on in `placement`. */
function moveReason(
  agent: AgentPlace,
  placement: Placement,
  seats: ReadonlyMap<string, Seat>,
  agents: readonly AgentPlace[],
  settings: SeatMoverSettings,
  now: Date,
): MoveReason | undefined {
  if (agent.paused) {
    // The board's audit rule 5: a paused agent is never moved.
    return undefined;
  }
  const connectionId = placement.get(agent.id);
  const seat = connectionId === undefined ? undefined : seats.get(connectionId);
  if (isPinned(agent, settings)) {
    // A pinned agent stays where the board put it, but not on a full seat: on
    // 29 Nov at 09:29 CET the timer agents sat 10+ minutes on a seat at 95% of
    // its week after the mover moved Nora off it.
    return usageReason(agent, seat, settings, now);
  }
  if (seat !== undefined && isExcluded(seat, settings)) {
    return "d-admin";
  }
  if (seat !== undefined && isPaidApi(seat)) {
    return "e-paid-api";
  }
  if (seat?.connection === "not-connected") {
    return "not-connected";
  }
  const others = connectionId === undefined ? [] : seatedOn(connectionId, placement, agents);
  // A light agent beside a reviewer stays: the reviewer chose that seat.
  const crowds = !isReviewer(agent, settings) && crowdsReviewer(agent, settings);
  if (crowds && others.some((other) => isRunningReviewer(other, settings))) {
    return "b-reviewer-seat";
  }
  return (
    usageReason(agent, seat, settings, now) ??
    heavyReason(agent, others, settings) ??
    (breaksQuietSeat(agent, others, settings) ? "g-quiet-seat" : undefined)
  );
}

function usageReason(
  agent: AgentPlace,
  seat: Seat | undefined,
  settings: SeatMoverSettings,
  now: Date,
): MoveReason | undefined {
  if (seat?.quotaHit === true) {
    return "quota-hit";
  }
  if (agent.parked) {
    return "parked";
  }
  if (seat?.reading === undefined) {
    // No reading: unknown is not a reason to move anyone off.
    return undefined;
  }
  if ((sessionPercentNow(seat, now) ?? 0) >= sessionStopFor(agent, settings)) {
    return "session-stop";
  }
  if (seat.projectionHandled !== true && projectedFull(seat, now)) {
    // Fast enough to fill the window before the next reading shows it (HAL-21372).
    return "session-projected";
  }
  return weekAllows(seat, agent, settings, now) ? undefined : "week-stop";
}

/** The heavy agents past the limit leave, the last by url key first. */
function heavyReason(
  agent: AgentPlace,
  seated: readonly AgentPlace[],
  settings: SeatMoverSettings,
): MoveReason | undefined {
  if (!isHeavy(agent, settings)) {
    return undefined;
  }
  const heavy = seated.filter((other) => isHeavy(other, settings) && !other.paused).sort(byKey);
  return heavy.indexOf(agent) >= settings.maxHeavyPerSeat ? "c-heavy-limit" : undefined;
}

/** Plans one pass's batch from the seats, the agents (with where they sit) and the settings. */
export function planMoves(
  seatList: readonly Seat[],
  agentList: readonly AgentPlace[],
  settings: SeatMoverSettings,
  now: Date,
): SeatPlan {
  const batch = new Batch(seatList, agentList, settings, now);
  const pinned = batch.agents.filter((agent) => isPinned(agent, settings));
  const movable = batch.agents.filter((agent) => !isPinned(agent, settings));
  const reviewers = movable.filter((agent) => isReviewer(agent, settings));
  // Reviewers first: they get the seats with the most 5-hour room, alone. One
  // sitting with a pinned agent moves now too, before spreading the others
  // can take the empty seat it needs (HAL-19464).
  for (const reviewer of reviewers) {
    batch.moveIfNeeded(reviewer, batch.reasonFor(reviewer) ?? reviewerSeatReason(reviewer, batch));
  }
  // Then the fast burners, who get the freshest seats left (the board's audit
  // rule 3), then heavy agents, whose limit is the tighter one, then everyone else.
  const rest = movable.filter((agent) => !isReviewer(agent, settings));
  const fast = rest.filter((agent) => isFastBurner(agent, settings));
  const slow = rest.filter((agent) => !isFastBurner(agent, settings));
  const ordered = [
    ...fast,
    ...slow.filter((agent) => isHeavy(agent, settings)),
    ...slow.filter((agent) => !isHeavy(agent, settings)),
  ];
  // Pinned agents last, off a full seat only: they need a seat without a
  // running heavy agent, and they keep together on it.
  for (const agent of [...ordered, ...pinned]) {
    batch.moveIfNeeded(agent, batch.reasonFor(agent));
  }
  // A reviewer whose company couldn't move off moves itself, if a seat may take it.
  // One joined by a reviewer's fallback move this pass stays: that is the break allowed (HAL-21737).
  // One already listed as stuck above stays listed once.
  for (const reviewer of reviewers) {
    if (
      batch.isCrowded(reviewer) &&
      !batch.hasMoved(reviewer) &&
      !batch.isStuck(reviewer) &&
      !batch.fallbackJoined(reviewer)
    ) {
      batch.moveIfNeeded(reviewer, "b-reviewer-not-alone");
    }
  }
  return finish(batch);
}

/** The batch while it is planned: where agents sit so far, the moves and who is stuck. */
class Batch {
  readonly seats: Map<string, Seat>;
  readonly agents: readonly AgentPlace[];
  /** Where agents sat before the batch. */
  readonly start: Placement;
  readonly placement = new Map<string, string>();
  readonly moves: Move[] = [];
  readonly stuck: Stuck[] = [];
  readonly settings: SeatMoverSettings;
  readonly now: Date;

  constructor(
    seatList: readonly Seat[],
    agentList: readonly AgentPlace[],
    settings: SeatMoverSettings,
    now: Date,
  ) {
    this.settings = settings;
    this.now = now;
    this.seats = new Map(seatList.map((seat) => [seat.connectionId, seat]));
    this.agents = [...agentList].sort(byKey);
    for (const agent of this.agents) {
      if (agent.connectionId !== undefined) {
        this.placement.set(agent.id, agent.connectionId);
      }
    }
    this.start = new Map(this.placement);
  }

  reasonFor(agent: AgentPlace): MoveReason | undefined {
    return moveReason(agent, this.placement, this.seats, this.agents, this.settings, this.now);
  }

  /** Whether the agent is already listed as stuck this pass. */
  isStuck(agent: AgentPlace): boolean {
    return this.stuck.some((stuck) => stuck.agent.id === agent.id);
  }

  /** Moves the agent to the best seat the checklist allows, or lists it as stuck. */
  moveIfNeeded(agent: AgentPlace, reason: MoveReason | undefined): void {
    if (reason === undefined || agent.paused) {
      return;
    }
    if (agent.recentlyMoved && companyReasons.has(reason)) {
      return;
    }
    const from = this.placement.get(agent.id);
    const move = this.pickMove(agent, from, reason);
    if (move === undefined) {
      this.stuck.push({ agent, from, reason });
      return;
    }
    this.placement.set(agent.id, move.to.connectionId);
    this.moves.push(move);
    const left = from === undefined ? undefined : this.seats.get(from);
    if (reason === "session-projected" && left !== undefined) {
      // One agent leaving is the answer to the seat's projection; the rest stay unless it holds after the next reading.
      this.seats.set(left.connectionId, { ...left, projectionHandled: true });
    }
  }

  /** The best checklist seat; else, for a seat the agent must leave anyway, an overflow or fallback seat. */
  pickMove(agent: AgentPlace, from: string | undefined, reason: MoveReason): Move | undefined {
    const preferEmpty = isReviewer(agent, this.settings);
    const timers = (seat: Seat) => (isPinned(agent, this.settings) && this.hasPinned(seat) ? 0 : 1);
    const to = [...this.seats.values()]
      .filter((seat) => this.refusal(seat, agent) === undefined)
      .sort((a, b) => timers(a) - timers(b) || this.compare(a, b, preferEmpty))[0];
    if (to !== undefined) {
      return { agent, from, to, reason };
    }
    if (!this.mayLeaveAnyway(from, reason)) {
      return undefined;
    }
    const overflowTo = preferEmpty ? this.overflowTarget(agent) : undefined;
    if (overflowTo !== undefined) {
      return { agent, from, to: overflowTo, reason, overflow: true };
    }
    const fallbackTo = this.fallbackTarget(agent, from);
    return fallbackTo === undefined
      ? undefined
      : { agent, from, to: fallbackTo, reason, fallback: true };
  }

  refusal(seat: Seat, agent: AgentPlace, overflow = false) {
    const { placement, agents, settings, now } = this;
    const arriving = this.arrivals(seat);
    return targetRefusal(seat, agent, placement, agents, settings, now, arriving, overflow);
  }

  /** The order of legal targets, with this batch's occupants and arrivals so far. */
  compare(a: Seat, b: Seat, preferEmpty: boolean): number {
    const occupants = (seat: Seat) => this.occupants(seat);
    const arrivals = (seat: Seat) => this.arrivals(seat);
    return compareTargets(a, b, occupants, arrivals, preferEmpty);
  }

  /**
   * An agent that no seat takes by the checklist must not stay on a full seat
   * (HAL-21372): full by quota, parked runs, its week, the general 5-hour stop,
   * its projection, or a seat nobody may use. A reviewer past only its own
   * lower stop waits for a checklist seat.
   */
  mayLeaveAnyway(from: string | undefined, reason: MoveReason): boolean {
    if (companyReasons.has(reason)) {
      return false;
    }
    if (reason !== "session-stop") {
      return true;
    }
    const seat = from === undefined ? undefined : this.seats.get(from);
    const percent = seat === undefined ? undefined : sessionPercentNow(seat, this.now);
    return percent !== undefined && percent >= this.settings.sessionMovePercent;
  }

  /** The emptiest seat the overflow rules allow a reviewer, by 5-hour use, then the usual order. */
  overflowTarget(agent: AgentPlace): Seat | undefined {
    const used = (seat: Seat) =>
      (seat.reading?.sessionPercent ?? 100) +
      this.settings.targetHeadroomPercent * this.arrivals(seat);
    return [...this.seats.values()]
      .filter((seat) => this.refusal(seat, agent, true) === undefined)
      .sort((a, b) => used(a) - used(b) || this.compare(a, b, true))[0];
  }

  /** The seat with the most projected 5-hour room the fallback rules allow (fallback.ts). */
  fallbackTarget(agent: AgentPlace, from: string | undefined): Seat | undefined {
    const { placement, agents, settings, now } = this;
    const staying = stayingUse(this.seats.get(from ?? ""), settings, now);
    if (staying < projectedStopPercent) {
      // Not heading for full before the next reading: waiting for a checklist seat costs nothing.
      return undefined;
    }
    const use = (seat: Seat) => projectedUse(seat, settings, now, this.arrivals(seat));
    const allows = (seat: Seat) =>
      fallbackRefusal(seat, agent, placement, agents, settings, now, this.arrivals(seat), staying);
    return [...this.seats.values()]
      .filter((seat) => allows(seat) === undefined)
      .sort((a, b) => use(a) - use(b) || this.compare(a, b, false))[0];
  }

  /** The agents on the seat that make it taken: neither a paused nor a pinned one does (HAL-21372). */
  occupants(seat: Seat): number {
    return seatedOn(seat.connectionId, this.placement, this.agents).filter(
      (agent) => !agent.paused && !isPinned(agent, this.settings),
    ).length;
  }

  /** A running pinned agent sits on the seat so far: the next pinned agent leaving a full seat joins it. */
  hasPinned(seat: Seat): boolean {
    return seatedOn(seat.connectionId, this.placement, this.agents).some(
      (agent) => isPinned(agent, this.settings) && !agent.paused,
    );
  }

  /**
   * How many agents on the seat its reading doesn't show yet: the ones this
   * batch has sent there so far, and the ones earlier passes moved there since
   * the reading (HAL-19695).
   */
  arrivals(seat: Seat): number {
    return seatedOn(seat.connectionId, this.placement, this.agents).filter(
      (agent) => this.start.get(agent.id) !== seat.connectionId || arrivedSinceReading(agent, seat),
    ).length;
  }

  /** A reviewer shares its seat with someone it may not sit with (item b). */
  isCrowded(reviewer: AgentPlace): boolean {
    const connectionId = this.placement.get(reviewer.id);
    return (
      connectionId !== undefined &&
      seatedOn(connectionId, this.placement, this.agents).some(
        (other) => other.id !== reviewer.id && crowdsReviewer(other, this.settings),
      )
    );
  }

  hasMoved(agent: AgentPlace): boolean {
    return this.moves.some((move) => move.agent.id === agent.id);
  }

  /** Whether a reviewer came to the agent's seat by a fallback move this pass. */
  fallbackJoined(agent: AgentPlace): boolean {
    const connectionId = this.placement.get(agent.id);
    return this.moves.some(
      (move) =>
        move.fallback === true &&
        move.to.connectionId === connectionId &&
        isReviewer(move.agent, this.settings),
    );
  }
}

/** Why a reviewer with no reason of its own still leaves: it shares its seat with one that stays. */
function reviewerSeatReason(reviewer: AgentPlace, batch: Batch): MoveReason | undefined {
  const { placement, agents, settings } = batch;
  if (sharesWithReviewer(reviewer, placement, agents, settings)) {
    return "b-reviewers-share";
  }
  const connectionId = placement.get(reviewer.id);
  const pinnedMate =
    connectionId !== undefined &&
    seatedOn(connectionId, placement, agents).some(
      (other) => other.id !== reviewer.id && isPinned(other, settings) && !other.paused,
    );
  return pinnedMate ? "b-reviewer-not-alone" : undefined;
}

function sharesWithReviewer(
  reviewer: AgentPlace,
  placement: Placement,
  agents: readonly AgentPlace[],
  settings: SeatMoverSettings,
): boolean {
  const connectionId = placement.get(reviewer.id);
  if (connectionId === undefined) {
    return false;
  }
  const otherReviewers = seatedOn(connectionId, placement, agents)
    .filter((other) => other.id !== reviewer.id && isRunningReviewer(other, settings))
    .sort(byKey);
  // The first reviewer by url key stays; the others leave.
  return otherReviewers.some((other) => byKey(other, reviewer) < 0);
}

/**
 * The last check: the batch must add no break on the seats it sends agents
 * to. If it would, nobody moves this pass. A break those seats already had
 * (say a third heavy agent that is stuck) doesn't stop the batch, or one
 * stuck agent would stop every move, every pass.
 */
function finish(batch: Batch): SeatPlan {
  const { moves, stuck } = batch;
  const targets = moves.map((move) => move.to.connectionId);
  // A reviewer sent to light or heavy company by the overflow or fallback rules is the one break allowed.
  const overflowTargets = new Set(
    moves
      .filter((move) => move.overflow === true || move.fallback === true)
      .map((move) => move.to.connectionId),
  );
  const allowed = (found: Break) =>
    found.rule === "b-reviewer-not-alone" && overflowTargets.has(found.connectionId);
  const breaksIn = (placement: Placement) =>
    breaks(targets, batch.seats, placement, batch.agents, batch.settings).filter(
      (found) => !allowed(found),
    );
  const before = breaksIn(batch.start);
  const refused = breaksIn(batch.placement).filter(
    (found) =>
      !before.some((had) => had.connectionId === found.connectionId && had.rule === found.rule),
  );
  return { moves: refused.length > 0 ? [] : moves, stuck, refused };
}
