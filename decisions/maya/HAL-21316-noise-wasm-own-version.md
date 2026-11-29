# Decision: the crate halonic-e2e-noise-wasm keeps its own version

- Approval: the Paperclip task HAL-21316, where Liam chose option (a) with conditions
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:+0HSEwxdyEK2CMvv0kP8HG5BtgNh2Yh0RJri3nXENvt4rcX3+E/sfopYFMkZdOF6ymvgobjW2TzNyds9x0AMDg==
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:OwFOJ4gk0MVbhdsP+h9fcas39P46xxNOglrk8FtD+9ZzptqQNU38LBQ3vSKY9T7LGnFuV6iEviUZ3MWC/m9QDg==

The `versions` check, `version:sync` and the two requirements below leave out the crate `halonic-e2e-noise-wasm`, named exactly, because its bytes are committed as `noise.wasm` and a version bump changes them, which turns the "committed noise.wasm is this build" step red on every release. The crate is pinned at `0.1.1`; every other crate still has to use `version.workspace = true`.

## Covers

- check.versions-agree
- check.app-version-sync
- tooling/check/
