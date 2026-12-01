# studio.src-tauri.project-mounts

- Status: draft
- Since: unreleased
- Source: HAL-22662 (HAL-22661 part 1: the WSL host can't reach a workspace on the Windows drive); Liam's plan approval on HAL-22662

Where the agent host runs in Halonic's WSL distro, before each call to that host, the shell shall bring its mounts in line with the folders the person has open on a Windows drive. For an open folder it hasn't mounted, it shall pick a mount name from the folder's last part (lowercased, with each run of other characters made one dash, `workspace` when nothing is left, and `-2`, `-3`, … added while another mount has the name or the name is an import mount's), mount the folder alone at `/mnt/halonic/<name>` with the updater's `project-mount` step, name that path to the host (requirement `studio.src-tauri.crates.agent-host.opened-workspaces`), and only once the host answered `noticed` answer that path to `agent_host_workspace_location` (requirement `studio.src-tauri.workspace-location`). For a mounted folder the person closed, it shall first stop answering its path, then tell the host to close it and wait for `noticed`, and only then unmount it with `project-unmount`; until that next call, a closed folder stays mounted and named to the host. If the host doesn't answer `noticed` to the close in time, then the shell shall log that and unmount the folder all the same, since the person closed it. If the distro can't mount a folder, then the shell shall name nothing for it. If the host doesn't answer `noticed` for a folder in time, then the shell shall unmount it again and not mount it again for that host. If the host doesn't answer `noticed` to a folder's open or close in time, then the shell shall give no other folder that mount name until the host stops, since the host may still serve the old workspace there. When the host stops or exits, the shell shall unmount every folder it had mounted for it before another host starts, and mount and name every open folder again for the new host. A folder inside the distro needs no mount. The shell shall log the mount name of each step, never the folder.

## Examples

- Given the host in the distro and `C:\…\Acme demo` open,
  when the page next calls the host,
  then the shell has mounted it at `/mnt/halonic/acme-demo`, named that path to the host, and only then answers it as the folder's location.
- Given that mount,
  when the person closes the folder and the page next calls the host,
  then the folder has no location, the host got `close_workspace` and answered, and then the folder was unmounted.
- Given a host that doesn't answer `noticed`,
  when the shell names a mount,
  then the folder has no location, the mount is gone again, and later calls don't mount it again for that host.
- Given that mount and a host that doesn't answer the close,
  when the person closes the folder and the page next calls the host,
  then the folder has no location and was unmounted all the same.
- Given a host that didn't answer the close of `C:\…\Acme demo` at `acme-demo`,
  when the person opens `D:\…\acme-demo`,
  then the shell mounts it at `acme-demo-2` until the host stops.
- Given `C:\…\Acme demo` and `D:\…\acme-demo` both open,
  when the shell mounts them,
  then they get `acme-demo` and `acme-demo-2`.
- Given the host stops,
  when another host starts,
  then the old mounts were unmounted first and every open folder is mounted and named again.

## What it doesn't cover

What the updater checks again as root, and how it mounts, is `infra/wsl-image` (`sandbox-srt.wsl-projects`, `sandbox-srt.wsl-mounts`). The host's side of the notices is `agent-host.opened-workspaces`. How the page uses the location is HAL-22661 part 2.
