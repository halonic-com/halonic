# paperclip.seat-mover-reviewer-overflow

- Status: active
- Since: unreleased
- Source: HAL-21372

When the Agent tools plugin's seat mover plans a pass and a reviewer must leave a full seat (a `provider_quota` failure, runs parked for it, the weekly stop, the general 5-hour stop of 80%, its projected 5-hour use, or a seat nobody may use) and no seat passes the checklist for it, the seat mover shall move the reviewer to the seat with the least 5-hour use, counting 10% for each agent sent there since its reading, that is below the general 5-hour stop, not projected full, passes the week, connection and quota items, is not an excluded seat or the paid API, and has no reviewer on it; there it may sit with light and heavy agents, and that seat's company is not counted as a break of the batch. A reviewer past only its own lower 5-hour stop (70%) doesn't move this way, and one that no such seat takes is left to the fallback move of `paperclip.seat-mover-fallback`, or stays where it is and is listed as stuck.

## Examples

- Given a reviewer alone on a seat at 100%, a seat at 65% with a heavy agent, an empty seat at 72% and three excluded seats at 0%,
  when the seat mover plans,
  then the reviewer moves to the seat at 65%.
- Given a reviewer on a full seat and only a seat with another reviewer on it,
  when the seat mover plans,
  then the reviewer takes no overflow seat, and moves there only as a fallback move (`paperclip.seat-mover-fallback`).
- Given a reviewer on a seat at 75% and only a seat with a heavy agent,
  when the seat mover plans,
  then the reviewer stays and is stuck.
