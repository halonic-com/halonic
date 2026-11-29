# studio.src-tauri.distro-runtime

- Status: draft
- Since: unreleased
- Source: HAL-14644; HAL-15147; HAL-15158; HAL-20594; `infra/wsl-image/files/halonic-runtime`; `infra/wsl-image/runtime-archive.sh`; HAL-21484 (one `prepare` call)

When the shell starts the host in Halonic's WSL distro, it shall, before anything runs the distro's host, read the runtime updater's `status`, in the same `wsl.exe` call as the clean-up of import mounts (the updater's fixed `prepare` step, within 30 seconds), or alone within 10 seconds when that step fails or the distro's updater refuses it as one it doesn't have (exit 2), and install the runtime the app pins (`halonic-runtime.json`'s `version` and `sha256`; found beside the app as `halonic-runtime.tar.gz`, in the profile or by a download, requirement `runtime-update-by-version`) unless `status` names that version as `current`. It shall check the archive's SHA-256 on Windows and send nothing when it differs, run only the updater's fixed `install <version> <sha256>` step as root, with the archive on standard input, and stop the step after 300 seconds. It shall refuse a manifest whose version or SHA-256 the updater would refuse. A build with no `halonic-runtime.json` beside the app shall keep the distro's runtime. A runtime that couldn't be installed shall refuse the start as `host_unavailable`, with the reason `runtime-missing`, only when `status`, read again after the failed install, answers that the distro has no current runtime or one below the pin's `minRuntime` (requirement `runtime-update-by-version`); when it names one at or above `minRuntime`, or couldn't be read, the host shall start on the distro's runtime. Each outcome shall be logged.

## Examples

- Given a distro whose `current` is `0.1.0` and a Studio that ships `0.1.1+0123456789ab`,
  when the page's first `agent_host_*` call starts the host in the distro,
  then the shell installs `0.1.1+0123456789ab` before the host starts, and logs "runtime: installed 0.1.1+0123456789ab".
- Given a distro whose `current` is already the version Studio ships,
  when the host starts there,
  then the shell runs no install.
- Given a distro with no runtime and an archive whose SHA-256 isn't the pinned one,
  when the host starts there,
  then nothing is sent into the distro and the call is refused as `host_unavailable` with the reason `runtime-missing`.
- Given a distro whose `current` is `0.1.0`, a `minRuntime` of `0.1.0` or none, and an install that takes longer than 300 seconds,
  when the host starts there,
  then the install is stopped, the host starts on `0.1.0`, and the log says why.
- Given a distro whose updater is older than the `prepare` step,
  when the host starts there,
  then the shell runs `cleanup-import-mounts` and `status` as two calls, as before, and logs that the step was missing.
- Given a distro whose `status` couldn't be read within 10 seconds and an install that fails,
  when the host starts there,
  then the host starts on whatever runtime the distro has, and the log says the status couldn't be read.
