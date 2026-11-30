# Decision: drop `BundledRuntime::or_downloaded` and its test

- Approval: the task asks for this change (HAL-20594, PR 4b; Liam's review nit on halonic#6988); Liam approves and signs this note in review
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:owXvIrhCbJCsO8yYuN9ZKFz8g3Z5hqAPsR0dhufUQIZvLWe1V7S6FBcY9P7oHwHjz/fwwTl4jCvTHEPeCMGQCQ==

## What changes

- `BundledRuntime::or_downloaded` leaves `crates/agent-host/src/bundled_runtime.rs`, and its test `runtime_update_takes_the_downloaded_runtime_when_only_its_pin_is_beside_the_app` leaves `bundled_runtime_tests.rs`.

## Why

halonic#6988 replaced the runtime's install with `runtime_update.rs`, whose `parts::resolve_part` finds the runtime beside the app first and then in the profile's `parts/` folder, under the same file name. Since then only that test called `or_downloaded`. The case it covered is still tested against the code that runs: `a_manifest_without_a_url_installs_the_runtime_beside_the_app` and `a_new_version_downloads_once_with_the_new_apps_pin` in `runtime_update_tests.rs`, and the resolver's tests in `parts_tests.rs`, which cover beside the app before `parts/`. No case loses its test.

## Covers

- apps/studio/src-tauri/crates/agent-host/src/bundled_runtime_tests.rs
