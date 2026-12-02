# studio.host-workspace-location

- Status: draft
- Since: unreleased
- Source: HAL-22663 (part 2 of HAL-22661); the shell's side is `apps/studio/src-tauri/requirements/workspace-location.md`

When the desktop app names the open workspace to the agent host, for listing a connector's tools in the Library, a run's connectors, its program copies and their sweep, and a model call, it shall name the folder as the shell's `agent_host_workspace_location` answers for the workspace's location. When the shell answers a path, the app shall send that path as the workspace, each agent's working folder as its workspace path joined with `/` under it, and the trust grant with that path as its location; when the shell answers `null`, it shall send the workspace's own location, each agent's folder as the shell resolves it, and the saved grant unchanged. The app shall key the approvals of listed tools, for the Library's review, its waiting list and a run's check, by the folder the host knows: the shell's path, or the workspace's own location when it answers `null`.

## Examples

- Given a workspace at `C:\…\Acme demo` whose host path is `/mnt/halonic/acme-demo`,
  when the Library lists the `notes` connector's tools,
  then the host gets `/mnt/halonic/acme-demo` as the workspace, `/mnt/halonic/acme-demo/files/agents/coder` as the `coder` agent's folder and a grant for `/mnt/halonic/acme-demo`, and the approvals are kept for `/mnt/halonic/acme-demo`.
- Given that workspace, when a run of the saved files starts the `notes` connector,
  then the host gets the same workspace, folders and grant, and the run checks the approvals kept for `/mnt/halonic/acme-demo`.
- Given that workspace, when a run of the live version needs a copy, or the engine sweeps the copies,
  then the host gets `/mnt/halonic/acme-demo` as the copies' workspace.
- Given that workspace, when the Library asks a model through the host,
  then the host gets `/mnt/halonic/acme-demo` as the workspace.
- Given a host beside the shell, which answers `null`,
  then the host gets the workspace's own location and the saved grant, unchanged.
