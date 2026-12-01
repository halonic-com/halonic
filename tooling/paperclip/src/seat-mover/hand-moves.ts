import type { AgentRow, SeatMoverMemory } from "./pass.ts";

/**
 * The memory with each hand move since the last pass noted as a move, so
 * the cooldown keeps the mover from reversing it (the board's rule of
 * 30 Nov): only a full seat or parked runs move that agent again within the
 * cooldown, and so do the agents already on the seat it landed on. A hand
 * move is an agent sitting on another seat than at the last pass that the
 * mover didn't send there. Every agent's seat is kept for the
 * next pass. Answers the same memory object when nothing changed.
 */
export function noteHandMoves(
  memory: SeatMoverMemory,
  seatOf: (agent: AgentRow) => string | undefined,
  agents: readonly AgentRow[],
  now: Date,
): SeatMoverMemory {
  const seenOn: Record<string, string> = {};
  const handMoved: [string, string][] = [];
  for (const agent of agents) {
    const seat = seatOf(agent);
    if (seat === undefined) {
      continue;
    }
    seenOn[agent.id] = seat;
    const before = memory.seenOn?.[agent.id];
    if (before !== undefined && before !== seat && memory.movedTo?.[agent.id] !== seat) {
      handMoved.push([agent.id, seat]);
    }
  }
  if (handMoved.length === 0 && sameSeats(memory.seenOn ?? {}, seenOn)) {
    return memory;
  }
  // The agents already on a seat a hand move landed on are kept too, so the
  // arrangement isn't undone by moving them instead. They get no `movedTo`:
  // they didn't arrive, so they don't count against the seat's headroom.
  const landedOn = new Set(handMoved.map(([, seat]) => seat));
  const kept = Object.entries(seenOn).filter(([, seat]) => landedOn.has(seat));
  const at = now.toISOString();
  return {
    ...memory,
    seenOn,
    movedAt: { ...memory.movedAt, ...Object.fromEntries(kept.map(([id]) => [id, at])) },
    movedTo: { ...memory.movedTo, ...Object.fromEntries(handMoved) },
  };
}

function sameSeats(a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}
