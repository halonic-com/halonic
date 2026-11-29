# Decision: the tauri job builds the app's rules to WebAssembly and checks the committed file

- Approval: Paperclip task HAL-21575 (row 5c of the plan on HAL-21548), section 2 of the design note `decisions/liam/HAL-21552-app-rules-design.md`; Julian reviews this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:Tm2IfWmdxacFQwDYezhenI8ArsiTXH9BJ3z3ALv7u9fpDZ0KLsnxaOk89+XgvEQ5JgdVdG7GuaoHCCCUWZLcCA==

The design note puts the app's rules, the crate `apps/studio/src-tauri/crates/app-rules`, into the agent host as WebAssembly, the same way as the Noise session (`decisions/owen/HAL-12236-e2e-noise.md`, `decisions/owen/HAL-12236-02-e2e-noise-adapter.md`). The new adapter `packages/adapters/app-rules` commits `src/app-rules.wasm`. This pull request changes `ci.yml` in four places and nothing else in it:

- **The build.** After the Noise steps, a new step runs clippy for `wasm32-unknown-unknown` (the crate's `src/exports.rs` only compiles there) and builds the `.wasm` with the crate's reproducible `app-rules-wasm` profile (the `noise-wasm` profile under another name) and remapped paths. It is uploaded as the `app-rules-wasm` artifact, so the author can commit the right file without Rust.
- **The committed file must be the build.** The next step compares the committed `app-rules.wasm` with the build byte for byte and fails if they differ, naming both sha256 sums.
- **The area filter.** The `tauri` area also runs on a changed `app-rules.wasm`, so a new `.wasm` without a crate change is checked too.
- **The notices.** The crate-tree step now also lists the crates of `halonic-app-rules` for the WebAssembly target (`serde`, `serde_json`, `sha2` and theirs), and fails if one is missing from `THIRD-PARTY-NOTICES.txt`.

No new dependency: the crate keeps `serde`, `serde_json` and `sha2`, and there is no `wasm-bindgen`.

## Covers

- .github/
