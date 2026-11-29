# paperclip.seat-mover-fallback

- Status: active
- Since: unreleased
- Source: HAL-21372, HAL-21737

When the Agent tools plugin's seat mover plans a pass and an agent must leave its seat for a reason other than who it sits with, no seat passes the checklist for it (nor, for a reviewer, the overflow rules of `paperclip.seat-mover-reviewer-overflow`), and its seat is full by a `provider_quota` failure or parked runs, nobody may use it, or its 5-hour use is projected at or past 95% by its next reading, the seat mover shall move the agent as a fallback move to the seat with the least projected 5-hour use, counting 10% for each agent sent there since its reading, that stays below 100% with this agent, has less projected use than staying, and passes every other checklist item (the week, not an excluded seat or the paid API, connected and read, no quota failure or parked runs, and the company items, where a reviewer may sit with any agents, another reviewer too, and nobody else joins a reviewer's seat). The batch comment calls it a fallback move. A reviewer past only its own lower 5-hour stop (70%) doesn't move this way, and an agent that no such seat takes stays where it is and is listed as stuck.

## Examples

- Given two agents on a seat at 81% projected at 99%, seats at 74% and 76%, and three excluded seats at 0%,
  when the seat mover plans,
  then one agent moves to the seat at 74% and the other to the seat at 76%, both as fallback moves.
- Given an agent on a seat at 85% with no rate and a seat at 74%,
  when the seat mover plans,
  then the agent stays and is listed as stuck.
- Given an agent on a seat projected at 96%, a seat projected at 98% and an excluded seat at 0%,
  when the seat mover plans,
  then the agent stays and is listed as stuck.
- Given a heavy agent on a seat projected at 99%, the quiet seat at 70% and a seat at 76%,
  when the seat mover plans,
  then the heavy agent moves to the seat at 76%.
- Given a reviewer on a seat projected at 99%, a seat at 40% and a seat at 60% each with another reviewer on it, and three excluded seats at 0%,
  when the seat mover plans,
  then the reviewer moves to the seat at 40% as a fallback move.
- Given a light agent on a seat projected at 99% and only a seat at 40% with a reviewer on it,
  when the seat mover plans,
  then the light agent stays and is listed as stuck.
