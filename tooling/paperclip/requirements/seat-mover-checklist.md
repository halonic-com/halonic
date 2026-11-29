# paperclip.seat-mover-checklist

- Status: active
- Since: unreleased
- Source: HAL-19354, HAL-19695; the board's pre-move checklist on HAL-16116 and its audit rules on HAL-19354 (26 Nov)

When the Agent tools plugin's seat mover plans a pass, it shall move an agent off its seat when the seat is at its 5-hour stop (80%, 70% for a reviewer) by its reading or by its 5-hour use carried at its rate (see `paperclip.seat-mover-projection`) up to now, when that is higher, at the weekly hard stop (95%), or past the weekly stop (88%) for a fast burner, when a run on the seat failed with `provider_quota` since the seat's reading or in the last 30 minutes (and the 5-hour reset the reading reports hasn't come since), when the agent has runs parked for that seat, or naming no seat, that never started, when it sits on an excluded seat or the paid API, when it is a running heavy agent on a reviewer's seat, when it is a heavy agent past the limit on its seat, or when it is a running heavy agent on the quiet seat; and it shall send each one only to a seat that passes every checklist item: (a) the week below 88%, or below 95% when its weekly reset is less than 24 hours away, any week on the reset-fill list; (b) no reviewer on it, and for a reviewer no other reviewer, running heavy agent or never-move agent on it, reviewers first and to an empty seat when one may take them, then the seat with the fewest agents sent to it since its reading and the most 5-hour room, then the fast burners; (c) at most two running heavy agents on it; (d) not an excluded seat (Admin); (e) not the paid API; (f) below the moving agent's 5-hour stop, counting the seat's 5-hour use projected to its next reading when that is higher than its reading, with 10% of the window kept for that agent (or its own burn rate from the settings over the 30 minutes until the next reading, when that is more) and for each agent sent there since the seat's reading (by this pass, or by an earlier pass if the agent still sits there), not full by a `provider_quota` failure, and no runs parked waiting for it; (g) for a running heavy agent, not the quiet seat, and for a never-move agent no running heavy agent on it; the quiet seat is any seat an agent on the never-move list (the seat starter and the timer agents) sits on.

An agent no seat may take stays where it is and is listed as stuck. Each move is checked against the placement the batch has left so far, and a finished batch that would add a break on a seat it sends agents to (a reviewer with another reviewer, a running heavy agent or a never-move agent, too many heavy agents, anyone on an excluded seat or the paid API, or a running heavy agent on the quiet seat) is not sent; a break the seat already had before the batch doesn't stop it. A paused agent never moves; an agent on the never-move list never moves for where it sits, only off a full seat (its 5-hour or weekly stop, a `provider_quota` failure or parked runs), after everyone else, to the seat another one of them went to when that seat may take it, and never to a seat with a running heavy agent; an agent the mover moved less than two hours ago moves again only when it is parked or its seat is full or unusable, not for who it sits with; a seat without a usable reading moves nobody for its use and takes nobody. The stops, lists and limits are settings with these defaults.

## Examples

- Given an agent on a seat at 80% of its 5-hour window and seats at 40% and 20%,
  when the seat mover plans,
  then the agent moves to the seat at 20%.
- Given a reviewer that must move, an occupied seat at 0% and empty seats at 30% and 10%,
  when the seat mover plans,
  then the reviewer moves to the empty seat at 10%.
- Given a reviewer that must move, no empty seat with room, a seat of two light agents at 20% and a seat of a heavy agent at 0%,
  when the seat mover plans,
  then the reviewer joins the light agents, and they stay.
- Given three agents leaving a full seat, a seat at 72% and a seat at 55%,
  when the seat mover plans,
  then two go to the seat at 55% and the third is stuck.
- Given a seat at 65% of its 5-hour window read at 09:47 and an agent an earlier pass moved there at 09:55,
  when another agent must move at 10:00,
  then that seat doesn't take it; had the earlier move been at 09:30, before the reading, it would.
- Given a full seat and a seat with two running heavy agents,
  when a heavy and a light agent must move,
  then the light agent may join that seat and the heavy one may not.
- Given an agent that must move and only Admin, the paid API and a seat at 95% of its week left,
  when the seat mover plans,
  then it moves nobody and lists the agent as stuck.
- Given the timer agents' seat at 5% of its 5-hour window and another seat at 40%,
  when a heavy agent must move,
  then it moves to the seat at 40%, and a light agent may join the timer agents' seat.
- Given the reset-fill seat at 97% of its week,
  when an agent must move,
  then that seat may take it.
- Given a seat at 89% of its week with its reset four days away and a light agent on it,
  when another light agent and a fast burner must move,
  then neither may go there, and the light agent on it stays.
- Given a seat read at 72% of its 5-hour window 19 minutes ago and rising 30% an hour,
  when the seat mover plans,
  then the agents on it move off, as from a seat at its 5-hour stop.
- Given a third heavy agent the mover moved an hour ago,
  when the seat mover plans,
  then it stays; two hours after its move it leaves.
- Given a seat at 74% rising 31% an hour, 21 minutes before its next reading, with one heavy agent on it,
  when a heavy agent must leave a reviewer's seat,
  then it doesn't go there.
- Given the timer agents on a seat at 95% of its week, a seat with a heavy agent and two seats with light agents at 5% and 24%,
  when the seat mover plans,
  then all the timer agents move to the light seat at 5%.
