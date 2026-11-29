# paperclip.seat-mover-projection

- Status: active
- Since: unreleased
- Source: HAL-21372

The Agent tools plugin's seat mover shall keep each seat's last two 5-hour readings between passes, and take the rate of the seat's 5-hour use from them, or from the window's start at 0% when the reading before is from an earlier window or missing; a falling use gives no rate. When a seat's use projected at that rate to its next reading (the gap between its last two readings after its newest, at most 30 minutes, or now if that is past), or to the 5-hour window's reset when that comes first, is at or past 95%, the seat mover shall move an agent off that seat, the reviewers first, and send no agent to it. Once an agent left a seat for its projection, the projection moves nobody else off that seat until its next reading.

## Examples

- Given a reviewer and a light agent on a seat at 48% 28 minutes into its 5-hour window, and an empty seat at 10%,
  when the seat mover plans,
  then the reviewer moves to the empty seat and the light agent stays.
- Given a seat at 54% that rose 15% in the 10 minutes since its reading before,
  when an agent must move and another seat is at 60%,
  then the agent goes to the seat at 60%.
- Given a seat at 48% projected at 88% by its next reading,
  when the seat mover plans,
  then nobody moves off it.
- Given a seat at 91% rising 31% an hour whose 5-hour window resets in 11 minutes, and a seat at 82% with no agent on it,
  when the seat mover plans,
  then one agent moves off the first seat to the second.
