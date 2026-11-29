# Decision: the open-timings summary reads the agent host's own timing lines

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21482 (Liam's decision on the task: keep only the timing rows when the marker saves less than 300 ms)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:5TM8Y6pN/m2EviPmWj+3EvzU6VmZrA10gFtuwv34v+mc/nbcc2Z59JyIyEoEH5m1v2vRlfSo/z371omUK83KCA==
- Task: HAL-21482 (option A of the HAL-21469 load-time breakdown)

## What changes

- New requirement `agent-host.start-timing`: when the executable serves (the full host, an
  engine or messaging-only), it writes `timings: payload check <ms> ms (digests|unpacked), module
  load <ms> ms` to stderr. The shell already keeps that in `shell.log` under the source
  `agent host` or `engine`. `--version` and the sandbox commands never write it, because the
  Windows installer shows their stderr to people when a sandbox check or removal fails.
- `open-timings.summary` gains rows for those two lines (`agent host: payload check (digests)`,
  `agent host: module load`, the same for `engine:`) and one example. Its rule "a line from
  another source shall not count" now makes an exception for these two lines.
- The payload check itself doesn't change: every launch still checks every digest. The marker
  proposed first on this task was dropped, and this note doesn't cover it.

## Why

The task set out to cut ~2.2 s from each start by not hashing the payload every time. The
Windows installer job measured that hashing is not where the time goes: the digest check takes
729 ms for the host and 321 ms for an engine, against 400 ms and 240 ms with a marker, while
loading the host module takes about 2.1 s. The engine saves 81 ms, and the host's 329 ms comes
from two different runs, so the marker doesn't earn the weaker fence. The timing rows stay, so
option B (module load) can show its gain on the same job.

## Covers

- open-timings.summary
