# studio-click-test.sandbox-setup-step

- Status: active
- Since: unreleased
- Source: HAL-22125 (HAL-20595's "Done when": the nightly sets up WSL from parts downloaded from the pre-release)

When the steps of `studio-click-test.library-list-column` have run, and before those of `studio-click-test.code-page-step`, the click test shall open Settings › Agent sandbox and, when its chip reads **Needs setting up** and no sandbox part is beside the app, press **Set up the sandbox** and wait until the chip reads **Ready**. The step's note shall name the bytes the setup downloaded, from the sizes in the pins beside the app of each part not already kept in the profile's `parts` folder, and the release it downloaded them from. When the runner can't run WSL 2 (the chip reads **Not available** or **Restart needed**), the step shall be "skipped", with the reason and the screen's words in its note.

## Examples

- Given the chip reads Needs setting up, pins for `halonic-wsl` (80,000,000 bytes) and `halonic-runtime` (20,000,000 bytes) and no part kept,
  when the setup ends Ready,
  then the step passes with "Downloaded 100,000,000 bytes from" the pins' release.
- Given `halonic-wsl.tar.gz` beside the app,
  then the step fails as `PARTS_BESIDE_APP` without pressing Set up.
- Given the chip reads Not available,
  then the step is "skipped", its note starting "Skipped: this runner can't run Halonic's WSL 2 sandbox."
- Given the setup ends on "The sandbox isn't set up: …",
  then the step fails as `SETUP_FAILED` with the screen's words.
