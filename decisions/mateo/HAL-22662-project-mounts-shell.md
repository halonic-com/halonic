# Decision: the shell mounts the open Windows-drive workspaces for the host in the WSL distro

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22662 (Liam's plan approval: PR C, with the open and close order, the id-0 rule and the forged-frame test)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:rxx9NX3V2+obMKaQXrVmI0jIVa5A3wU0I/gQqK3l8t6I5xoHz0s5/F3okSVbWaaepQmQodnQSa58ur2GiW+RBg==

## What changes

`studio.src-tauri.crates.agent-host.opened-workspaces`: a host in Halonic's WSL distro is now
told of folders too, but only of the `/mnt/halonic/<name>` paths where the shell mounted an open
Windows-drive folder, never a Windows path. The notice goes on the relay's id 0, only when the
relay answers the host's secrets. Before unmounting, the shell sends the new
`{"op":"close_workspace","folder":…}` and waits for `noticed`. The relay passes a client's bytes
only on the client's own id, so a frame forged inside them never reaches id 0; a new test sends
one.

`studio.src-tauri.crates.agent-host.wsl-launch`: "project names and paths shall never be
arguments" becomes "a project's path shall never be an argument". The `project-mount` and
`project-unmount` steps take one mount name, in the form the updater accepts (lowercase letters,
digits and dashes, at most 100, never an import mount's name), refused otherwise before
`wsl.exe` starts. The folder goes on standard input, checked as the updater checks it.

`studio.src-tauri.project-mounts` is new: when the shell mounts, names, closes and unmounts, in
that order, and what happens when the distro or the host fails.

No test is weakened, skipped or removed.

## Why

With the WSL host, no workspace on the Windows drive was reachable by the host (HAL-22661). The
design already mounts each such project alone at `/mnt/halonic/<name>`
(`sandbox-srt.wsl-projects`); this is the shell's side of it. The name has to be an argument for
the updater to know which mount point is which; it is the shell's own, in a fixed form, and the
updater checks it again as root.

## Covers

- studio.src-tauri.crates.agent-host.opened-workspaces
- studio.src-tauri.crates.agent-host.wsl-launch
