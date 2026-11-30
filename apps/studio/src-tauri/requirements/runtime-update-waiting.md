# studio.src-tauri.runtime-update-waiting

- Status: draft
- Since: unreleased
- Source: HAL-20594 (plan HAL-20583, design 5); requirement `runtime-update-by-version`

The shell shall keep how the runtime's update last ended when it started the host in Halonic's WSL distro, and `agent_host_runtime_update` shall answer it as `{ waiting, hostStopped }`: `waiting` when the update failed, whether or not the host started, and `hostStopped` when the distro's runtime was below the pin's `minRuntime`, or none, so the host stayed stopped. It shall answer `null` before any start has updated the runtime, and whenever the sandbox choice runs the host beside the shell, which has no runtime to update. Reading it shall never start the host or call `wsl.exe`. `agent_host_runtime_update_retry` shall run the update again as a start does, taking the host's lock only for each `status` read and the install, so neither runs beside a start, and never while it finds or downloads the part, and answer the status it left, or `null` for the host beside the shell, which never fetches a part. A host that runs shall keep running. The WSL setup and the runtime's update shall share one set of download locks, so a part never downloads twice at once. A `minRuntime` that isn't a plain `<major>.<minor>.<patch>` shall make the pin one that can't be read. Both commands shall be granted only to the app's own local windows on Windows, never to the Studio the computer serves.

## Examples

- Given a start whose update failed on a distro below `minRuntime`,
  when the page calls `agent_host_runtime_update`,
  then it gets `{ waiting: true, hostStopped: true }`.
- Given the sandbox choice runs the host beside the shell,
  when the page calls `agent_host_runtime_update`,
  then it gets `null`.
- Given a pin whose `minRuntime` is `0.2.0-rc.2`,
  when the host starts in the distro,
  then the pin can't be read and the host stays stopped.
