# studio.src-tauri.runtime-update-by-version

- Status: draft
- Since: unreleased
- Source: HAL-20583 (plan revision 3, design 5 and the Security section), HAL-20594

When the shell starts the host in Halonic's WSL distro, it shall read the runtime's pin (`halonic-runtime.json`) from the app's folder, and only when the updater's `status` names another version as `current`, or none, shall it find the pinned runtime (requirement `sandbox-parts-download`: beside the app, then the profile's `parts/`, then a download from the pin's URL) and install it. A `status` that doesn't answer shall be read once more before anything is downloaded; while it still can't be read, only a copy beside the app or in the profile's `parts/` shall be installed, never a download. It shall never download anything named by an update's `latest.json`, and the native sandbox shall never fetch a part. Once the distro's `current` is the pinned version, the downloaded copy shall be deleted. When the runtime can't be found, downloaded or installed, the shell shall read `status` again and compare the distro's runtime with the pin's `minRuntime` by release (`<major>.<minor>.<patch>`, build data after `+` aside, a pre-release below its release, and a version it can't compare counting as below). A runtime below `minRuntime`, or none, shall refuse the start as `host_unavailable` with the reason `runtime-missing`, so the host never starts on it, including a runtime that `halonic-runtime rollback` made current; a runtime at or above `minRuntime`, or a `status` that couldn't be read, shall let the host start on it. Either way, the log shall say "sandbox update waiting", and the next start shall try the update again. A pinned runtime below its own `minRuntime` shall not start the host either. A manifest with no `url`, as a build without release assets ships, shall be used only beside the app, with no floor; any other pin that can't be read shall keep the host stopped.

## Examples

- Given a distro whose `current` is the pinned `0.1.1+0123456789ab`,
  when the host starts there,
  then nothing is downloaded or installed.
- Given a distro on `0.1.0+aaaaaaaaaaaa` and an app that pins `0.1.1+0123456789ab` with no copy beside it,
  when the host starts there after the update's restart,
  then the runtime is downloaded once from the pin's URL, installed, its downloaded copy deleted, and the next start downloads nothing.
- Given `minRuntime` `0.1.1`, a distro on `0.1.0+aaaaaaaaaaaa` and no connection,
  when the host starts there,
  then the start is refused with the reason `runtime-missing`, and the log says "sandbox update waiting".
- Given `minRuntime` `0.1.0`, a distro rolled back to `0.0.9+bbbbbbbbbbbb`, and an install that fails,
  when the host starts there,
  then the host stays stopped.
- Given `minRuntime` `0.1.0`, a distro on `0.1.0+aaaaaaaaaaaa` and no connection,
  when the host starts there,
  then the host starts on `0.1.0+aaaaaaaaaaaa`, and the log says "sandbox update waiting".
