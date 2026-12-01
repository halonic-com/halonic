import type { AgentRow, SeatMoverMemory } from "./pass.ts";

/**
 * The memory with each hand move since the last pass noted as a move, so
 * the cooldown keeps the mover from reversing it (the board's rule of
 * 30 Nov): only a full seat or parked runs move that agent again within the
 * cooldown, and so do the agents already on the seat it landed on. A hand
 * move is an agent sitting on another seat than at the last pass that the
 * mover didn't send there. Every agent's seat is kept for the
 * next pass, with the time it was seen. Seats seen longer ago than
 * `seenFreshMinutes` don't count: after the mover was off for hours, a seat
 * change since then may be its own old move or a reset of the arrangement,
 * so nobody gets a cooldown for it.
 */
export function noteHandMoves(
  memory: SeatMoverMemory,
  seatOf: (agent: AgentRow) => string | undefined,
  agents: readonly AgentRow[],
  now: Date,
): SeatMoverMemory {
  const fresh = seenRecently(memory.seenAt, now);
  const seenOn: Record<string, string> = {};
  const handMoved: [string, string][] = [];
  for (const agent of agents) {
    const seat = seatOf(agent);
    if (seat === undefined) {
      continue;
    }
    seenOn[agent.id] = seat;
    const before = memory.seenOn?.[agent.id];
    if (fresh && before !== undefined && before !== seat && memory.movedTo?.[agent.id] !== seat) {
      handMoved.push([agent.id, seat]);
    }
  }
  const at = now.toISOString();
  if (handMoved.length === 0) {
    return { ...memory, seenOn, seenAt: at };
  }
  // The agents already on a seat a hand move landed on are kept too, so the
  // arrangement isn't undone by moving them instead. They get no `movedTo`:
  // they didn't arrive, so they don't count against the seat's headroom.
  const landedOn = new Set(handMoved.map(([, seat]) => seat));
  const kept = Object.entries(seenOn).filter(([, seat]) => landedOn.has(seat));
  return {
    ...memory,
    seenOn,
    seenAt: at,
    movedAt: { ...memory.movedAt, ...Object.fromEntries(kept.map(([id]) => [id, at])) },
    movedTo: { ...memory.movedTo, ...Object.fromEntries(handMoved) },
  };
}

/**
 * How old the last pass's seats may be and still show a hand move. The job
 * runs every minute, so this allows a few missed passes, not a stopped mover.
 */
const seenFreshMinutes = 10;

function seenRecently(seenAt: string | undefined, now: Date) {
  if (seenAt === undefined) {
    return false;
  }
  const age = now.getTime() - Date.parse(seenAt);
  return age >= 0 && age <= seenFreshMinutes * 60_000;
}
