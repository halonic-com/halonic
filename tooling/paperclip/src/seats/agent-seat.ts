/**
 * Which seat an agent's runs use, from the fields of its Paperclip settings
 * that choose a Claude sign-in, or from its responsible user's default
 * connection. No I/O here: the history job reads the fields and the seats'
 * settings, and keeps only the seat id this returns.
 */

import type { SeatId } from "./records.ts";

/** The parts of an agent's settings that choose its Claude sign-in. */
export interface AgentSignInFields {
  /** `CLAUDE_CONFIG_DIR` in the agent's environment, which wins over its connection. */
  readonly configDir: string | undefined;
  /** The connection the agent's settings name (`runtimeConfig.aiConnection.connectionId`). */
  readonly connectionId: string | undefined;
  /**
   * True when the agent runs on its responsible user's default connection
   * (`runtimeConfig.aiConnection.mode` is `responsible_user`).
   */
  readonly followsUserDefault: boolean;
  /** The responsible user of the agent's newest run; `undefined` before its first or when it had none. */
  readonly responsibleUserId: string | undefined;
}

/** What a seat's settings say about how agents reach it. */
export interface SeatSignIn {
  readonly id: SeatId;
  readonly configDir: string;
  readonly connectionId: string | undefined;
}

/**
 * The seat behind a user's default connection, as the board set it. The
 * plugin can't read Paperclip's defaults itself: they aren't in the tables
 * a plugin may read.
 */
export interface UserSeat {
  readonly userId: string;
  readonly seatId: SeatId;
}

/** How an agent reached its seat. */
export type SeatWay = "folder" | "connection" | "user-default";

/** Why an agent is on no seat, so the history job can say so. */
export type NoSeatReason =
  | "other-folder"
  | "other-connection"
  | "no-responsible-user"
  | "user-default-not-set"
  | "no-sign-in";

export type AgentSeatMatch =
  | { readonly seatId: SeatId; readonly via: SeatWay }
  | { readonly seatId: undefined; readonly reason: NoSeatReason };

/**
 * The seat the agent is on and how, or why it is on none. A folder of its
 * own in the agent's environment decides first, as it does for Paperclip;
 * then its own connection; then, for an agent that follows its responsible
 * user's default, the seat the board set for that user.
 */
export function agentSeatMatch(
  agent: AgentSignInFields,
  seats: readonly SeatSignIn[],
  userSeats: readonly UserSeat[] = [],
): AgentSeatMatch {
  if (agent.configDir !== undefined) {
    const folder = withoutTrailingSlash(agent.configDir);
    const seat = seats.find((candidate) => withoutTrailingSlash(candidate.configDir) === folder);
    return seat === undefined
      ? { seatId: undefined, reason: "other-folder" }
      : { seatId: seat.id, via: "folder" };
  }
  if (agent.connectionId !== undefined) {
    const seat = seats.find((candidate) => candidate.connectionId === agent.connectionId);
    return seat === undefined
      ? { seatId: undefined, reason: "other-connection" }
      : { seatId: seat.id, via: "connection" };
  }
  if (!agent.followsUserDefault) {
    return { seatId: undefined, reason: "no-sign-in" };
  }
  if (agent.responsibleUserId === undefined) {
    return { seatId: undefined, reason: "no-responsible-user" };
  }
  const seatId = userDefaultSeat(agent.responsibleUserId, seats, userSeats);
  return seatId === undefined
    ? { seatId: undefined, reason: "user-default-not-set" }
    : { seatId, via: "user-default" };
}

/** The seat the agent is on, or `undefined` when its sign-in is none of the seats. */
export function agentSeat(
  agent: AgentSignInFields,
  seats: readonly SeatSignIn[],
  userSeats: readonly UserSeat[] = [],
): SeatId | undefined {
  return agentSeatMatch(agent, seats, userSeats).seatId;
}

/** True when the agent's seat comes from whichever user is responsible for a run. */
export function onUserDefault(agent: AgentSignInFields): boolean {
  return (
    agent.configDir === undefined && agent.connectionId === undefined && agent.followsUserDefault
  );
}

/** The seat the board set for `userId`'s default, if it is one of `seats`. */
export function userDefaultSeat(
  userId: string,
  seats: readonly SeatSignIn[],
  userSeats: readonly UserSeat[],
): SeatId | undefined {
  const seatId = userSeats.find((entry) => entry.userId === userId)?.seatId;
  return seats.some((seat) => seat.id === seatId) ? seatId : undefined;
}

function withoutTrailingSlash(folder: string): string {
  return folder.length > 1 ? folder.replace(/\/+$/, "") : folder;
}
