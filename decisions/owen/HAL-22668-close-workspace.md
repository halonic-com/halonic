# Decision: the agent host stops serving a folder the shell closes

- Task: HAL-22668 (part C of HAL-22662, the WSL host)
- Approval: Liam's plan OK on HAL-22662 (the host stops serving a closed folder before the shell
  unmounts it), and his decision on HAL-22668 that a close also closes the folder's connectors;
  Liam signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:MljxmDQAjrdB2ojYh7isAMDrGkGTG05kZHJsXAlVMJcfubOPd+6p7jX6imucmGgOBheqwOhGdJkqtEHva+K3BQ==

## What changes

- Requirement `agent-host.opened-workspaces` gains the shell's `close_workspace` notice on
  connection id 0: the host stops serving a folder a shell notice added (never one named at
  start) and answers `noticed`, so the shell can unmount the folder only after that. The host also closes the connectors
  opened in the folder and answers only once they have closed. A run still going in the folder is
  named under "What it doesn't cover": the host doesn't track runs by workspace. The line
  "A folder isn't taken away when it is closed: that can come later" is removed, since it now is.
- `apps/agent-host/src/stdio/shell-channel.test.ts`: the case that sent a well-formed
  `close_workspace` notice to the secrets channel now expects the channel to take it; malformed
  close notices (an extra field, an empty folder) and an unknown `op` still go to secrets.

## Why

For the WSL host the shell mounts a Windows folder and must unmount it on close. The host must stop
serving it first, so a route never reaches a folder that is being taken away, and no connector's
program keeps working in it (an `umount` could fail while one does).

## Tests

No test was skipped or weakened. One test case changes its expectation because the behaviour it
pinned (a close notice is not a notice) is what this change replaces; new tests cover the close.

## Covers

- apps/agent-host/requirements/opened-workspaces.md
- apps/agent-host/src/stdio/shell-channel.test.ts
