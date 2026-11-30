# first-run.bar-won

- Status: active
- Since: unreleased
- Source: HAL-22374 (gap G3 of the first-run flow check on HAL-22363); first-run-flow 2 and 8b.3 (HAL-7985); `first-run.bar`, `first-run.you-did-it`

While "You did it" shows the first win in the open folder, the First Run feature shall keep the first-run bar with all four steps ticked, each read as "done", none marked current, and no way out, so the person sees the strip finish. When "You did it" closes, the bar shall be gone. The bar shall not stay in another folder, nor after a restart, when "You did it" is gone too.

## Examples

- Given the first run's Approve finished its run,
  when "You did it" shows,
  then the bar reads "1 Demo, done 2 Model, done 3 Run, done 4 Approve, done" with nothing at its right.
- Given "You did it" shows,
  when the person presses **Close**,
  then the bar is gone.
