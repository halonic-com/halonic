# paperclip.seat-mover-run-caps

- Status: active
- Since: unreleased
- Source: HAL-19354

When the Agent tools plugin's `seat-move` job runs with its mode on `shadow` or `act` and its run-cap mode on `shadow` or `act`, it shall, for each agent the board saved a run-cap range for (`runCaps`, such as `tomas=4-8`) that sits on a seat with a reading and isn't moved in this pass, plan its `heartbeat.maxConcurrentRuns`: back into the range when it is outside it, except that a cap below the range stays on an excluded seat or the paid API; down to the bottom of the range when the seat is full (its 5-hour use, projected to its next reading, at or past the 5-hour stop, a recent `provider_quota` failure, or runs parked waiting for it); and, on a seat that is neither excluded nor the paid API, up by one when that projected use is below the raise line (50% by default), the seat's week is below the weekly stop, the cap is below the top of the range and the agent's cap went up fewer than `runCapRaisesPerHour` times (2 by default) in the last hour. It shall never touch an agent without a range.

In run-cap mode `shadow` it shall set nothing and comment the planned caps on the log task only when they changed. In run-cap mode `act` it shall, for each change, read the agent, leave it when its cap changed since the read, send its whole `runtimeConfig` back with only `heartbeat.maxConcurrentRuns` changed, log an error when its seat changed with it, remember each raise for an hour, and comment the caps it set on the log task. With the run-cap mode `off` (the default) or no ranges, it changes no cap.

## Examples

- Given the range `tomas=4-8`, Tomas at cap 5 on a seat at 20% for 5 hours,
  when the job runs in run-cap mode `act`,
  then Tomas's cap becomes 6 and nothing else in his runtimeConfig changes.
- Given two raises of Tomas's cap in the last hour,
  when the job runs,
  then his cap stays.
- Given Tomas at cap 7 on a seat projected at 94% by its next reading,
  when the job runs,
  then his cap becomes 4.
- Given an agent without a range,
  when the job runs,
  then its cap is never changed.
- Given the range `tomas=4-8` and Tomas at cap 2 on an excluded seat or the paid API,
  when the job runs,
  then his cap stays 2; at cap 10 on the paid API, it becomes 8.
