# Decision: update the WSL runtime by version, with a runtime floor

- Approval: the task asks for this change (HAL-20594, PR 4 of the plan on HAL-20583, design 5, which Liam approved and Julian approved for security); Liam approves and signs this note in review
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:y14XOkgUCvURX2qERMQdCfsWzPBGf9ZUpsCvRDOlv2isUg0GeIos8YYwFo4alXgd7+w2SxAMeN6cvet9K7tMAg==

## What changes

- The runtime the shell installs into Halonic's distro now comes from the app's own pin, found beside the app, in the profile's `parts/` or by a download (the 3a resolver), and only when the distro's `current` is another version. Nothing is taken from an update's `latest.json`.
- The pin's `minRuntime` is a floor. When the update fails, the host starts on a runtime at or above it, as before. On a runtime below it, or none, the host stays stopped (`runtime-missing`), and that includes a runtime that `halonic-runtime rollback` made current. Requirement `distro-runtime` (draft) said a failed install stopped the start only when the distro had no runtime. It now also stops the start below the floor, and its install example logs "runtime: installed <version>" without "(was …)".
- `install_bundled_runtime` and `runtime_ending` leave `agent_host_updates.rs` for `crates/agent-host/src/runtime_update.rs` and `src/agent_host_runtime.rs`. Their three tests move with them. The log test is now in `agent_host_runtime_tests.rs`. The two failed-install tests (no runtime left, and a `status` that couldn't be read) are now in `runtime_update_tests.rs` against the new function, still under `distro-runtime`. No case lost a test.

## Why

The board's decision on HAL-20583: the runtime becomes its own release asset, and an update downloads it only when its version changed. Julian's security review asked that a failed update fail closed when the distro's runtime is below the floor, including after a rollback.

## Covers

- studio.src-tauri.distro-runtime
- apps/studio/src-tauri/src/agent_host_updates_tests.rs
