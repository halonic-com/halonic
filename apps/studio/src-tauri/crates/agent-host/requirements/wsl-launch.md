# studio.src-tauri.crates.agent-host.wsl-launch

- Status: draft
- Since: unreleased
- Source: HAL-5396; design HAL-3779 section 5.1; security review HAL-5407 (W7); HAL-12444; HAL-21484 (the security updates after the start); HAL-22662 (the project mount steps)

When the shell starts a program in Halonic's WSL distro, it shall start `wsl.exe` by its full path in the `System32` folder of `%SystemRoot%`, never through `PATH`, and only when `%SystemRoot%` is a full path on a drive with no `..` in it. It shall always pass `-d halonic`, an explicit user with `-u`, `--cd /` and `--exec` with the program's full path in the distro, so no shell reads the arguments, and only fixed arguments after it: the agent host runs as `halonic` (`-u halonic`), never as the distro's default user, and gets `--profile-folder` with the `halonic` user's `~/.local/share/halonic`, and the runtime updater runs as root (`-u root`) with one step and, to install, a version and a SHA-256 in the form the updater accepts, and to mount or unmount an open Windows-drive workspace (`project-mount`, `project-unmount`), a mount name in the form the updater accepts: lowercase letters, digits and dashes, not starting with a dash, at most 100 characters, and never an import mount's name. A version, SHA-256 or mount name in any other form shall be refused before `wsl.exe` starts. A project's path shall never be an argument: `project-mount` gets the Windows folder as one line on its standard input, and only an absolute drive folder without control characters and without an empty, `.` or `..` part, which the shell checks before `wsl.exe` starts. It shall remove `WSLENV` from the command's environment, so no Windows variable crosses into the distro.

## Examples

- Given `%SystemRoot%` is the Windows folder on drive C,
  when the shell starts the agent host in the distro,
  then it runs `wsl.exe` from that folder's `System32` with `-d halonic -u halonic --cd / --exec /opt/halonic/current/bin/halonic-agent-host --profile-folder` and the `halonic` user's data folder, without `WSLENV`.
- Given `%SystemRoot%` isn't set, or is a relative or network path,
  when the shell would start `wsl.exe`,
  then it refuses and starts nothing.
- Given a version `$(x)` or `current`,
  when the shell would install a runtime,
  then it refuses and starts nothing.
- Given the open folder `C:\…\Acme demo` and the mount name `acme-demo`,
  when the shell mounts it,
  then it runs the runtime updater as root with exactly `project-mount acme-demo` and the folder on standard input; a name such as `Acme`, `-acme` or `import-` with 32 hex digits, or a folder with a `..` part, is refused and starts nothing.
- Given the shell starts the agent host in the distro,
  when it first cleans up the import mounts a crash left behind and reads the updater's `status`,
  then it runs the runtime updater as root with the one step `prepare` and no other argument, within a time limit, which runs `cleanup-import-mounts` and then `status` in one call (HAL-21484),
  and starts the host whether the clean-up succeeded, failed or ran out of time; a distro whose updater refuses `prepare` (exit 2) gets `cleanup-import-mounts` and `status` as two steps, each with no other argument.
- Given the shell has started the agent host in the distro,
  when it runs the distro's security updates after the start, so they never hold it up,
  then it runs the runtime updater as root with the one step `security-update` and no other argument, within a time limit,
  and leaves the host running whether that step installed updates, skipped them (as the updater does while a sandbox session runs), failed or ran out of time,
  and then reads the updater's `status` within a time limit.
