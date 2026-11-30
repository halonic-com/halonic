# halonic-approval-confirmer

The desktop's approval confirmer (HAL-21572, plan approved by Liam on HAL-22361): the Ed25519 key the Studio shell signs its answers to the agent host's approval desk with (`agent-host.approval-desk-gate`). Plain Rust with no Tauri types; the shell's `agent_host_confirmer.rs` keeps it in app state and registers it with each host it starts.

- **One key, kept in the keychain.** `Confirmer::load_or_create` reads the key from the keychain's confirmer entry (`halonic-keychain`: service `halonic-approval`, user `approval-confirmer`), or makes one with `ring` and keeps it there first. No secret name reaches that entry, so no page, agent host or CLI call reads it.
- **No keychain, no key.** When the keychain can't be reached, or its entry holds something that isn't a key, no key is made and nothing is replaced: the error says "no keychain, so no confirmer key", and every approval the host asks for stays declined.
- **Only the public key leaves the shell,** in the `{"op":"confirmer_key","publicKey":…}` notice for the host's start-up channel, as base64url without padding.
- **The signed text is the desk's,** `approvalSignedText` in `@halonicjs/app`: `halonic-approval/v1`, the host, the approval's id, its digest and `yes` or `no`, one per line. `Confirmer::sign` signs nothing whose id, host or digest isn't in the desk's strict format, so no field can carry a newline.
- **A lost key** (a wiped keychain, a copied profile): the host keeps the first key forever and answers `taken` to any other. The fix is `LOST_KEY_FIX`: close Studio, delete `approvals/confirmer-key.json` in the Halonic profile folder, and open Studio again. The shell's log names it whenever the host answers `taken`.

`ring` is pinned to the version `rustls` already brings in (approved on HAL-22361), so the crate adds no new code to the build. The requirement in `requirements/` is a draft until the trace check reads `cargo test` results; until then, each test's name starts with `approval_confirmer_`.
