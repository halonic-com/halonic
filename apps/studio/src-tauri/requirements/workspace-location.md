# studio.src-tauri.workspace-location

- Status: draft
- Since: unreleased
- Source: HAL-22662 (HAL-22661 part 1: the WSL host can't reach a workspace on the Windows drive); Liam's plan approval on HAL-22662

When the page calls `agent_host_workspace_location` with an open workspace's folder, the shell shall answer `null` where the host runs beside the shell, and start no host. Where the host runs in Halonic's WSL distro, the shell shall answer `/mnt/halonic/<name>` only while it has that folder mounted there and has named it to the host, and `null` otherwise. The command shall mount, name and start nothing.

## Examples

- Given the host beside the shell,
  when the page calls `agent_host_workspace_location` for `C:\…\Acme demo`,
  then it answers `null`.
- Given the host in the distro, and `C:\…\Acme demo` mounted as `acme-demo` and named to the host,
  when the page calls `agent_host_workspace_location` for that folder,
  then it answers `/mnt/halonic/acme-demo`; for any other folder, or after the shell unmounts it, `null`.

## What it doesn't cover

How the distro mounts a folder is `sandbox-srt.wsl-projects` and `sandbox-srt.wsl-mounts`. How the page uses the answer is the page's own requirement (HAL-22661 part 2).
