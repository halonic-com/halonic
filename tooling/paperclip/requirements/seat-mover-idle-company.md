# paperclip.seat-mover-idle-company

- Status: active
- Since: unreleased
- Source: HAL-21372

When the Agent tools plugin's seat mover orders the seats that may take an agent, it shall not count a paused agent or an agent on the never-move list as sitting on a seat, for a reviewer's preference for an empty seat and for the number of agents on a seat. When it applies the checklist's company items (`paperclip.seat-mover-checklist`, items b and g), a paused agent shall count as no company: it doesn't make a seat a reviewer's seat, doesn't keep a reviewer from a seat, and doesn't make a seat the quiet seat. An agent on the never-move list that isn't paused still makes its seat the quiet seat.

## Examples

- Given a reviewer on a seat at 75%, a seat at 10% with only a paused agent and an empty seat at 30%,
  when the seat mover plans,
  then the reviewer moves to the seat at 10%.
- Given two reviewers on a seat at 10%, one of them paused,
  when the seat mover plans,
  then nobody moves.
- Given a heavy agent on a seat at 85% and a seat at 5% with only a paused never-move agent,
  when the seat mover plans,
  then the heavy agent moves to the seat at 5%.
- Given a light agent on a seat at 85%, a seat at 20% with one light agent and a seat at 20% with only a never-move agent,
  when the seat mover plans,
  then the light agent moves to the seat with the never-move agent.
