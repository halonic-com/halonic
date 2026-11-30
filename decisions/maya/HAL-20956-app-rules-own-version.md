# Decision: the crate halonic-app-rules keeps its own version, like halonic-e2e-noise-wasm

- Approval: the Paperclip task HAL-21952, where Liam chose option (a)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:+2B+wFZf8F31rY0uDZ83hvYDRZnWw8KjcvPnQOeyiBBjcPaH+ay409CWq0wnusdVBSmTmrjl7FFpIRmeqd1NAQ==

The `versions` check, `version:sync` and the two requirements below leave out the crate `halonic-app-rules` as well as `halonic-e2e-noise-wasm`, both named exactly, because the bytes of `app-rules.wasm` are committed and a version bump changes them, which turns the "app-rules.wasm matches the build" step red on every release. The crate is pinned at `0.1.1`; every other crate still has to use `version.workspace = true`.

## Covers

- check.versions-agree
- check.app-version-sync
- tooling/check/
