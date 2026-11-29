# app-rules.same-as-native

- Status: active
- Since: unreleased
- Source: HAL-21575 (row 5c of the plan on HAL-21548); design note `decisions/liam/HAL-21552-app-rules-design.md`

The `app-rules.wasm` module shall answer every request exactly as the crate `halonic-app-rules`
answers it natively, so the agent host and any other client get the same verdict as the desktop shell.

## Examples

- Given the vectors in `apps/studio/src-tauri/crates/app-rules/tests/vectors.json`, the crate's own
  test cases as requests, which the crate's native test `tests/json_call.rs` checks,
  when the adapter sends each request to the module,
  then each answer equals the file's.
- Given each location in the crate's `tests/fixtures/file-names.tsv`,
  when the adapter asks the module for its record file's name,
  then the name is the fixture's.
