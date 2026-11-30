# Decision: halonic-app-rules keeps its own version, like halonic-e2e-noise-wasm

- Approval: HAL-21952 (option a)
- Kind: internal

The committed `app-rules.wasm` embeds the crate's version, so a release's version bump changed its bytes and turned
`ci-ok` red on the Version packages pull request. The `versions` check now lets `halonic-app-rules` keep its own
version next to `halonic-e2e-noise-wasm` (a named list, never a pattern), in the manifest rule, the Cargo.lock check
and `version:sync`. A test shows a bump leaves both crates' versions unchanged.

## Covers

- tooling/check/
