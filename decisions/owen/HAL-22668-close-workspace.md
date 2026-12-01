# Decision: the agent host stops serving a folder the shell closes

- Task: HAL-22668 (part C of HAL-22662, the WSL host)
- Approval: HAL-22668, asked for by Liam on the task; Liam signs this note
- Kind: internal

## What changes

- Requirement `agent-host.opened-workspaces` gains the shell's `close_workspace` notice on
  connection id 0: the host stops serving a folder a shell notice added (never one named at
  start) and answers `noticed`, so the shell can unmount the folder only after that. The line
  "A folder isn't taken away when it is closed: that can come later" is removed, since it now is.
- `apps/agent-host/src/stdio/shell-channel.test.ts`: the case that sent a well-formed
  `close_workspace` notice to the secrets channel now expects the channel to take it; malformed
  close notices (an extra field, an empty folder) and an unknown `op` still go to secrets.

## Why

For the WSL host the shell mounts a Windows folder and must unmount it on close. The host must stop
serving it first, so a route never reaches a folder that is being taken away.

## Tests

No test was skipped or weakened. One test case changes its expectation because the behaviour it
pinned (a close notice is not a notice) is what this change replaces; new tests cover the close.

## Covers

- apps/agent-host/requirements/opened-workspaces.md
- apps/agent-host/src/stdio/shell-channel.test.ts
