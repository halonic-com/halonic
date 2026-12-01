/**
 * The seat mover's settings (HAL-19354), as the board saves them under
 * `seatMover` in the Agent tools plugin's settings. Only the board can change
 * a plugin's settings, so the switch to `act` is board-only.
 */

/** `off`: reads nothing. `shadow`: plans and logs, moves nobody. `act`: moves agents. */
export type SeatMoverMode = "off" | "shadow" | "act";

/** The lowest and highest `heartbeat.maxConcurrentRuns` the board allows an agent. */
export interface CapRange {
  readonly min: number;
  readonly max: number;
}

export interface SeatMoverSettings {
  readonly mode: SeatMoverMode;
  /**
   * Url keys of the reviewers: none shares a seat with another reviewer, a
   * running heavy agent or a pinned agent. Each takes an empty seat when one
   * may take it, else light company; nobody joins a reviewer's seat.
   */
  readonly reviewers: readonly string[];
  /** Url keys of the heavy agents: at most `maxHeavyPerSeat` of them share a seat. */
  readonly heavy: readonly string[];
  /**
   * Url keys of the fast burners: they pick a seat right after the reviewers,
   * and sit on a reserve seat (one past the weekly stop) only when its weekly
   * reset is less than `resetSoonHours` away.
   */
  readonly fastBurners: readonly string[];
  /**
   * How fast an agent fills a seat's 5-hour window, in percent an hour, by url
   * key; agents without one count at `targetHeadroomPercent` when they arrive.
   */
  readonly burnPerHour: Readonly<Record<string, number>>;
  /** Url keys of agents the mover never moves (the seat starter). */
  readonly pinned: readonly string[];
  /** Seat names the board is draining to its weekly limit: the weekly stop doesn't apply to them. */
  readonly resetFill: readonly string[];
  /** Seat names or connection ids no agent is ever placed on (the Admin seat). */
  readonly excludedSeats: readonly string[];
  /** The key or id of the plugin whose `seats` data holds the readings; set by the board. */
  readonly readingsPlugin: string | undefined;
  /** Move off, and never onto, a seat at this much of its 5-hour window. */
  readonly sessionMovePercent: number;
  /** The same for a reviewer, who moves earlier (HAL-19202). */
  readonly reviewerSessionMovePercent: number;
  /**
   * How much of the 5-hour window each agent moved onto a seat is counted as
   * using: a seat takes an agent only while its reading plus this, for that
   * agent and each one already sent there this pass, stays below the stop.
   */
  readonly targetHeadroomPercent: number;
  /** A seat a run failed on with `provider_quota` this many minutes ago is full, whatever its reading. */
  readonly quotaFullMinutes: number;
  /**
   * A seat at this much of its week is a reserve seat: only agents that aren't
   * fast burners sit there, unless its weekly reset is less than
   * `resetSoonHours` away.
   */
  readonly weekMovePercent: number;
  readonly resetSoonHours: number;
  /** Nobody sits on a seat at this much of its week (reset-fill seats excepted). */
  readonly weekHardStopPercent: number;
  /** An agent the mover moved this recently moves again only when parked or its seat is full. */
  readonly moveCooldownMinutes: number;
  readonly maxHeavyPerSeat: number;
  /** A reading older than this many minutes counts as unknown: nobody moves onto that seat. */
  readonly readingMaxAgeMinutes: number;
  /** The task each batch of moves is logged on, one comment per batch (HAL-16116). */
  readonly logTask: string | undefined;
  /** The task told once when an agent must move and no seat may take it. */
  readonly boardTask: string | undefined;
  /** The run-cap step's own mode; `off` until the board says go, whatever `mode` is. */
  readonly runCapMode: SeatMoverMode;
  /** Url key → the range of `heartbeat.maxConcurrentRuns` the board allows; agents without one are never touched. */
  readonly runCaps: Readonly<Record<string, CapRange>>;
  /** A cap goes up only while its seat's projected 5-hour use stays below this. */
  readonly runCapRaiseBelowPercent: number;
  /** At most this many raises of one agent's cap an hour. */
  readonly runCapRaisesPerHour: number;
}

export const defaultSeatMoverSettings: SeatMoverSettings = {
  mode: "shadow",
  reviewers: ["liam", "julian"],
  heavy: ["mateo", "elena", "tomas", "owen", "priya", "ravi"],
  fastBurners: ["julian", "liam", "elena", "tomas"],
  burnPerHour: {},
  pinned: ["pip"],
  resetFill: ["Ravi"],
  excludedSeats: ["Admin"],
  readingsPlugin: undefined,
  sessionMovePercent: 80,
  reviewerSessionMovePercent: 70,
  targetHeadroomPercent: 10,
  quotaFullMinutes: 30,
  weekMovePercent: 88,
  resetSoonHours: 24,
  weekHardStopPercent: 95,
  moveCooldownMinutes: 120,
  maxHeavyPerSeat: 2,
  readingMaxAgeMinutes: 45,
  logTask: undefined,
  boardTask: undefined,
  runCapMode: "off",
  runCaps: {},
  runCapRaiseBelowPercent: 50,
  runCapRaisesPerHour: 2,
};

const modes: readonly SeatMoverMode[] = ["off", "shadow", "act"];

function words(value: unknown, fallback: readonly string[]): readonly string[] {
  if (!Array.isArray(value)) {
    return fallback;
  }
  return value.filter((item): item is string => typeof item === "string" && item.trim() !== "");
}

function percent(value: unknown, fallback: number): number {
  return typeof value === "number" && value > 0 && value <= 100 ? value : fallback;
}

function positive(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

/** The highest burn an agent can have: a whole 5-hour window in an hour, so it still fits a fresh seat. */
export const maxBurnPerHour = 100;

/**
 * Reads `key=percent` entries, such as `nora=84`; an entry without a usable
 * percent is skipped, and a rate over `maxBurnPerHour` counts as that cap.
 */
export function burnRates(
  value: unknown,
  fallback: Readonly<Record<string, number>>,
): Readonly<Record<string, number>> {
  if (!Array.isArray(value)) {
    return fallback;
  }
  const rates: Record<string, number> = {};
  for (const entry of words(value, [])) {
    const [key, rate] = entry.split("=").map((part) => part.trim());
    const perHour = Number(rate);
    if (key !== undefined && key !== "" && Number.isFinite(perHour) && perHour > 0) {
      rates[key] = Math.min(perHour, maxBurnPerHour);
    }
  }
  return rates;
}

/** The highest run cap a range may name. */
export const maxRunCap = 20;

/**
 * Reads `key=min-max` entries, such as `tomas=4-8`; an entry without two whole
 * numbers from 1 to `maxRunCap`, lowest first, is skipped.
 */
export function capRanges(value: unknown): Readonly<Record<string, CapRange>> {
  const ranges: Record<string, CapRange> = {};
  for (const entry of words(value, [])) {
    const [key, range] = entry.split("=").map((part) => part.trim());
    const [min, max] = (range ?? "").split("-").map((part) => Number(part.trim()));
    const whole = (cap: number | undefined): cap is number =>
      cap !== undefined && Number.isInteger(cap) && cap >= 1 && cap <= maxRunCap;
    if (key !== undefined && key !== "" && whole(min) && whole(max) && min <= max) {
      ranges[key.toLowerCase()] = { min, max };
    }
  }
  return ranges;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

/** Reads `seatMover`; anything odd falls back to its default, and an unknown mode to `shadow`. */
export function readSeatMoverSettings(
  config: Readonly<Record<string, unknown>>,
): SeatMoverSettings {
  const section = (config["seatMover"] ?? {}) as Record<string, unknown>;
  const d = defaultSeatMoverSettings;
  const mode = modes.find((candidate) => candidate === section["mode"]) ?? d.mode;
  return {
    mode,
    reviewers: words(section["reviewers"], d.reviewers),
    heavy: words(section["heavy"], d.heavy),
    fastBurners: words(section["fastBurners"], d.fastBurners),
    burnPerHour: burnRates(section["burnPerHour"], d.burnPerHour),
    pinned: words(section["pinned"], d.pinned),
    resetFill: words(section["resetFill"], d.resetFill),
    excludedSeats: words(section["excludedSeats"], d.excludedSeats),
    readingsPlugin: text(section["readingsPlugin"]),
    sessionMovePercent: percent(section["sessionMovePercent"], d.sessionMovePercent),
    reviewerSessionMovePercent: percent(
      section["reviewerSessionMovePercent"],
      d.reviewerSessionMovePercent,
    ),
    targetHeadroomPercent: percent(section["targetHeadroomPercent"], d.targetHeadroomPercent),
    quotaFullMinutes: positive(section["quotaFullMinutes"], d.quotaFullMinutes),
    weekMovePercent: percent(section["weekMovePercent"], d.weekMovePercent),
    resetSoonHours: positive(section["resetSoonHours"], d.resetSoonHours),
    weekHardStopPercent: percent(section["weekHardStopPercent"], d.weekHardStopPercent),
    moveCooldownMinutes: positive(section["moveCooldownMinutes"], d.moveCooldownMinutes),
    maxHeavyPerSeat: positive(section["maxHeavyPerSeat"], d.maxHeavyPerSeat),
    readingMaxAgeMinutes: positive(section["readingMaxAgeMinutes"], d.readingMaxAgeMinutes),
    logTask: text(section["logTask"]),
    boardTask: text(section["boardTask"]),
    runCapMode: modes.find((candidate) => candidate === section["runCapMode"]) ?? d.runCapMode,
    runCaps: capRanges(section["runCaps"]),
    runCapRaiseBelowPercent: percent(section["runCapRaiseBelowPercent"], d.runCapRaiseBelowPercent),
    runCapRaisesPerHour: positive(section["runCapRaisesPerHour"], d.runCapRaisesPerHour),
  };
}
