# Decision: ship the Windows installer without the sandbox parts

- Approval: the task asks for this change (HAL-20595, PR 5 of the plan on HAL-20583, which Liam approved and Julian approved for security); Liam approves and signs this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:/noNcIa4NPccMc8vqLROfDvZcF7COaAUfU7aAq0apv0+tdFi0tiDT3uPrP/ss4doIrRUhr/x/My7r2B1hIF9Bg==

## What changes

- `release.yml`: the `studio` build and both packs (`sign-test`, `sign-windows`) pass `-PinParts`, so the installer carries `halonic-runtime.json` and `halonic-wsl.json` and no archive. The app downloads the parts from the release when the user sets up WSL (PRs 3b and 4). The dry run's install checks for both pins, and the dry run checks that the installer it ships holds the pins the build wrote and no `.tar.gz`. Both runs write the installer's size to the job summary.
- `studio-preview.yml`: the installer and the release-version installer pass `-PinParts`. A build ref whose `build-installer.ps1` predates `-PinParts` still bundles the parts. The click test waits for `publish`, so WSL setup on a main build downloads from the pre-release. A failed publish doesn't skip it. A run that publishes nothing and built its own setups copies its parts into `%LOCALAPPDATA%\halonic\parts\<name>-<sha256>.tar.gz`, where a download leaves them, and the app checks them against its pins.
- No new secret, key, permission or environment.

## Why

The board's decision on HAL-20583: the installer ships without the WSL image and runtime, and setup downloads them only after the WSL choice. Choosing WSL now needs a connection; the native sandbox works offline. No released requirement says WSL setup works offline or from a bundled image (`studio.installer-wsl-image` and `studio.installer-wsl-runtime` are unreleased). Rollback is reverting this PR: the resolver prefers a part beside the app. From now on a published release on `halonic` or `halonic-preview` is never deleted, because every installed version's WSL setup needs its own release's parts.

## Tests

`installer-parts-pinned.test.ts`, `installer-preview-version.test.ts` and the `preview-*` tests still hold. The release dry run and the first Preview build after the merge are the end-to-end check, reported on HAL-20595.

## Covers

- .github/
