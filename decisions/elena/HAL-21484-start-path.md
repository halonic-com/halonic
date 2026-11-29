# Decision: the distro's security updates and start checks run after the host has started

- Task: HAL-21484
- Approval: Liam reviews the pull request and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:IEbcG5vca7MH539h4kcL0THgJ4JUfUZyMy8uspnaYF2pF+oV0VvUGG5lOpvJtoYfZWhaNq7+KdUFP5KdyDRDBw==

## What changes

- `studio.src-tauri.crates.agent-host.wsl-launch`: the example for the security updates says the shell runs them once the host has started in the distro, not before it, and leaves the host running whatever they do. The step itself (`security-update` as root, no other argument, a time limit) and the `status` read after it don't change.
- `studio.src-tauri.agent-host-commands`: the shell reads the updater's `status` and WSL's default distro once the host has started, without holding up the start or any other call, and again once the security updates have ended. `agent_host_security_updates` waits up to 25 seconds for the first read; a read that hasn't ended by then counts as overdue with no date, as before. Neither a slow nor a failing security update holds up the start.
- `studio.src-tauri.open-timings`: the start line in the distro names `wsl`, `mounts`, `runtime`, `copy` and `start`; a second line names `checks`, `security update` and `checks`, which run after the start.

## Why

The board's decision (HAL-21469, 29 Nov 2026, option C): the sandbox may start before that day's security updates have run. apt took 10 to 60 seconds on the first start of a day, and `status` plus the default distro up to 20 seconds more, all while the host's lock was held, so every page call waited for them. The updater refuses the updates while a sandbox session runs, so on a day a session starts first they are skipped; `status` then says how old the last ones are, and the page warns once they are 7 days old (`security-updates-overdue`, unchanged).

## Tests

No test was skipped, weakened or deleted. New: `open_timings_name_no_security_update_or_checks_in_the_distro_start` (the order of the start's steps), and in `agent_host_start_checks_tests.rs` a security update that hasn't ended holding up neither the start nor the page's answer, a failed one leaving the updates overdue, a first read that doesn't end in time counting as overdue, and no checks for the host beside the shell.

## Covers

- studio.src-tauri.crates.agent-host.wsl-launch
- studio.src-tauri.agent-host-commands
- studio.src-tauri.open-timings
