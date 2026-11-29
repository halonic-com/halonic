# Decision: one `prepare` call for the clean-up and the status, and one `setup` timing step

- Task: HAL-21484
- Approval: Liam reviews the pull request and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:bwF//MvKKPp4PSI3HBMCL8JxXBSr8ti2AwU5LEfSoFcz4OVEFdmCU5JEnCS3oo0K504jfWpbHiagWedX2tOUDA==

## What changes

- `studio.src-tauri.distro-runtime`: the shell reads the updater's `status` in the same `wsl.exe` call as the clean-up of import mounts, the updater's new fixed `prepare` step (30 seconds, the clean-up's 20 and the status's 10). When the step fails, `status` is read alone within 10 seconds. When the distro's updater doesn't have the step (exit 2), the clean-up and `status` run as two calls, as before. A new example says so.
- `studio.src-tauri.crates.agent-host.wsl-launch`: the clean-up example says the updater runs as root with the one step `prepare` and no other argument, and names the fallback to `cleanup-import-mounts` and `status`.
- `studio.src-tauri.open-timings`: the start line in the distro names `wsl`, `setup` and `start`. `setup` covers the clean-up, the runtime and the copy of the sandbox choice.

## Why

Option C of the load-time breakdown (HAL-21469, the board's decision) asks to merge the start's setup `wsl.exe` calls. Liam approved the plan on HAL-21484: one root call for the clean-up and the status, the copy kept as its own call as the `halonic` user, and a fallback for older updaters. Writing the choice as root (`runuser`) or putting a shell in front of `--exec` (against W7) were turned down. The runtime archive carries the updater, so a distro gets `prepare` with the next runtime install; until then the fallback keeps today's calls.

## Tests

No test was skipped, weakened or deleted. `open_timings_name_no_security_update_or_checks_in_the_distro_start` now expects `setup` then `start`, in place of `mounts`, `runtime`, `copy`, `start`, because those three are one step now. New: `prepare_reads_the_cleanup_and_the_current_runtime_from_one_call` and `prepare_tells_an_updater_without_the_step_from_one_that_failed`, `prepare` in `wsl_launch_runs_each_updater_step_as_root_with_fixed_arguments`, and `prepare` in `infra/wsl-image/check.sh` (exit 0 with a mount left, the clean-up line first, the status last, `halonic` refused). Liam's review of #7078: `agent_host_commands_keep_a_later_starts_checks_from_an_earlier_thread`, and the fake distro in the failed-update test now reports "not overdue" only after an update that ran.

## Covers

- studio.src-tauri.distro-runtime
- studio.src-tauri.crates.agent-host.wsl-launch
- studio.src-tauri.open-timings
