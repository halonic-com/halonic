# Decision: the page may ask the shell where the host sees an open workspace

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22662 (Liam's plan approval: PR A, the `agent_host_workspace_location` interface, lands first)
- Kind: internal
- Signature:
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:rBsAi6dggpdYwHOf1nWSzk96IG/dVinTkXBVuStqF0fYPWo1zWPDAq6wXhJ7YUCu55Se2CZbGpwhQBuDb9SZCg==

## What changes

`studio.src-tauri.served-page`: the connect page may also call the new
`agent_host_workspace_location` command, added to the list. Like `agent_host_request`, it is
local only and in the same capability (`desktop-agent-host.json`).

The command is new (`studio.src-tauri.workspace-location`). It answers `null` where the host runs
beside the shell, and with the host in Halonic's WSL distro the `/mnt/halonic/<name>` path the
shell mounted for that folder and named to the host, otherwise `null`. It only reads what the
shell keeps; it mounts, names and starts nothing. Until the distro's mount step lands
(HAL-22662), no folder is mounted, so it answers `null` everywhere.

No test is weakened, skipped or removed. The served-page test's list gains the command.

## Why

With the WSL host, every workspace route fails for a folder on the Windows drive, because the host
sees other paths than the page (HAL-22661). The page needs the host's path of the open folder;
landing the interface first lets the page's part build on it while the mount lands.

## Covers

- studio.src-tauri.served-page
