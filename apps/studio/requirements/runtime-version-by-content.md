# studio.runtime-version-by-content

- Status: active
- Since: unreleased
- Source: HAL-22101 (board, option B on HAL-20503: an update downloads the sandbox only when it changed); next to `studio.installer-parts-pinned`

When `infra/wsl-image/runtime-archive.sh` packs the WSL runtime with a release such as `0.1.2`, it shall write the runtime's version as `<release>+<the first 12 digits of the archive's SHA-256>`, so that two builds whose archives have the same bytes have the same version and Studio, which updates the runtime only when the pinned version isn't the distro's, downloads nothing for it. It shall stop when the release is empty, starts with a dot, has a character other than letters, digits, `.`, `_` and `-` (a `+` among them: the script adds the build part), or is longer than 51 characters, so the version stays within the updater's 64. The CI, release and Studio preview workflows shall give it the release alone; the Studio preview workflow shall add the commit only when it builds a ref whose script doesn't write that version line.

## Examples

- Given the same agent host executable packed twice, with release `0.1.2`,
  when both pins are read,
  then both have the same SHA-256 and the version `0.1.2+` and its first 12 digits.
- Given two different agent host executables,
  when each is packed with release `0.1.2`,
  then their versions differ.
- Given the release `0.1.2+0123456789ab`, an empty release or one of 52 characters,
  when the runtime is packed,
  then the script stops and writes no pin.
- Given the CI, release and Studio preview workflows,
  when they pack the runtime,
  then they give the script the release without a commit.
