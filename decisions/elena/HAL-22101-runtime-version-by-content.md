# Decision: version the WSL runtime by its content

- Approval: the task asks for this change (HAL-22101, the board's option B on HAL-20503: an update downloads the sandbox only when it changed); Liam approves and signs this note in review
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:iE1oFftfFbv2U5D6hObXVrT5mZpvP1SJTXoM/5QoIK+BGpSpa1f3YgjATSQIwNLfVDS9M3fVYNKrBEs31pxIBA==

## What changes

- `ci.yml`, `release.yml` and `studio-preview.yml` give `infra/wsl-image/runtime-archive.sh` the release alone, not `<release>+<commit>`. The script adds `+` and the archive's first 12 SHA-256 digits. `studio-preview.yml` still adds the commit for a `build-ref` older than this change, whose script doesn't add the hash.
- No new secret, key, permission, environment or job. The pins, the allow-list and the published asset names follow the version as before.

## Why

Studio updates the runtime whenever the pinned version isn't the distro's. With the commit in the version, every build got a new one, so every update downloaded the 54.5 MB runtime, even when its bytes were the same (previews .842 and .843: one sha256 under two versions).

## Tests

`apps/studio/src/studio/runtime-version-by-content.test.ts` (`studio.runtime-version-by-content`) runs the script and checks the three workflows. `infra/wsl-image/check.sh` packs with a release and installs under the version the pin names.

## Covers

- .github/
