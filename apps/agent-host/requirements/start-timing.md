# agent-host.start-timing

- Status: active
- Since: unreleased
- Source: HAL-21482, from the HAL-21469 load-time breakdown

When the agent host executable serves, as the full host, an engine or messaging-only, it shall write one line to standard error before it serves, `timings: payload check <ms> ms (<how>), module load <ms> ms`, where the payload check is the time to check or unpack the payload folder and remove old ones, `<how>` is `digests` when an earlier launch's folder had every digest or `unpacked` when this launch unpacked the payload (also when another launch's folder was found after this launch's unpack), and the module load is the time to load the host module from the payload. The line shall hold step names and whole milliseconds only. For `--version` and the sandbox commands, whose answers the Windows installer shows people, it shall write no such line.

## Examples

- Given a payload check of 12.6 ms on a folder an earlier launch unpacked, and a module load of 340.2 ms,
  when the host's start writes its line,
  then it is `timings: payload check 13 ms (digests), module load 340 ms`.
- Given the executable run with `--engine`,
  when it serves,
  then its standard error starts with the timing line.
- Given the executable run with `--version` or `--sandbox-check`,
  when it answers,
  then its standard error holds no timing line.
- Given a profile with no payload folder yet,
  when a launch unpacks it,
  then the payload check says `unpacked`, and a later launch's says `digests`.
