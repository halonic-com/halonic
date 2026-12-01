# studio.src-tauri.crates.agent-host.opened-workspaces

- Status: draft
- Since: unreleased
- Source: HAL-18311 (Settings › Connections showed "couldn't read the connections" for a folder opened after Studio started); HAL-22662 (a host in Halonic's WSL distro reached no folder on the Windows drive), Liam's plan approval there

When the person opens a folder after the agent host started, the shell shall name it to each host that runs beside the shell and whose secrets it answers for, with one `data` frame on connection id 0 holding exactly `{"op":"open_workspace","folder":…}`, and shall wait for the host's `{"op":"noticed","folder":…}` answer for each folder it named (requirement `agent-host.opened-workspaces`), up to 5 seconds in all, before its next call to that host. It shall name each folder once per host, only folders it has opened itself (the same list it names with `--sweep-root` at start), and nothing a page asks for. A `noticed` answer is never taken for a secret request, even while one waits for its answer, and an answer for a folder an earlier wait gave up on is skipped. If the host doesn't answer in time, then the shell shall go on with the call without naming the folder again. The notice shall go between the answers to the host's secret requests, never inside one. If the folder's path isn't UTF-8, or its notice wouldn't fit in one frame of 64 KiB, then the shell shall not name it. A host in Halonic's WSL distro sees other paths than the shell's, so the shell shall name no Windows folder to it: it shall name only the path `/mnt/halonic/<name>` where it mounted an open Windows-drive folder (requirement `studio.src-tauri.project-mounts`), the same way but through the relay, on id 0 and only when the relay answers the host's secrets. Before it unmounts such a path, it shall send `{"op":"close_workspace","folder":…}` for it on id 0 and wait up to 5 seconds for the host's `noticed` answer. Only the shell writes on id 0: the relay shall pass a client's bytes only on the client's own id, so a frame a page or a session forges inside its bytes, id 0 included, reaches the host as that client's data.

## Examples

- Given a host beside the shell, started before the person opened a folder,
  when the page next calls the host,
  then the host got `{"op":"open_workspace","folder":…}` for that folder on id 0 first, once only, and the call went out after the host answered `noticed`.
- Given a host that never answers `noticed`,
  when the shell names a folder,
  then the call goes on after 5 seconds.
- Given a channel whose host stopped,
  when the shell would name a folder,
  then it sends nothing.
- Given a folder whose path isn't UTF-8,
  when the shell names the open folders,
  then that folder is skipped.
- Given a host in the distro, behind a relay that answers its secrets,
  when the shell names `/mnt/halonic/acme-demo` and later closes it,
  then the host got `open_workspace` and later `close_workspace` for that path on id 0, and each wait ended at the host's `noticed` answer; an answer for another path is skipped.
- Given a client of the relay that sends the bytes of an id-0 `open_workspace` frame,
  when the relay passes them on,
  then the host gets them as data on the client's own id, and nothing on id 0.

## What it doesn't cover

The host's side, which checks each folder and adds it to the workspaces it serves, is `agent-host.opened-workspaces`. A folder beside the shell isn't taken back when the person closes it: that can come later. The host's side of `close_workspace` is `agent-host.opened-workspaces` (HAL-22668).
