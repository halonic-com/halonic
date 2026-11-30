# paperclip.seats-user-default

- Status: active
- Since: unreleased
- Source: HAL-18388; the board's requirement on HAL-17912 that Seat Supervisor see and manage a user's AI seat, not only agents' seats

While the `seats` plugin runs, an agent with no Claude folder and no connection of its own that runs on its responsible user's default connection shall count as on the seat the board set for that user in the plugin's settings, its cost rows shall count toward the seat of each run's own responsible user, and an agent on no seat shall always come with the reason why.

## Examples

- Given an agent with no connection of its own whose responsible user defaults to seat S,
  when its seat is worked out,
  then it is on S.
- Given an agent with a connection of its own,
  when its seat is worked out,
  then it is on that connection's seat, whatever its user's default is.
- Given an agent on its user's default whose cost rows come from runs of two responsible users,
  when `seats.history` sums its usage,
  then each row counts toward the seat of its own run's user.
- Given an agent on no seat,
  when `seats.history` runs,
  then its log line counts it under the reason it is on no seat.
