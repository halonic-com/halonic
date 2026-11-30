# agent-host.messaging-only

- Status: draft
- Since: unreleased
- Source: HAL-18311 (option A: messaging beside the shell on Windows, whatever runs the harnesses; security condition from Liam's decision); HAL-21778 (the native sandbox choice, read only); HAL-21572 (the approval desk its risky answers wait on)

When the agent host is started with `--messaging-only`, it shall serve `GET /v1/health`, the routes under `/v1/messaging/` and `/v1/paperclip/`, and, with a profile folder, `GET /v1/sandbox/choice`, `POST /v1/approvals/list` and `POST /v1/approvals/answer` only, and shall answer every other path with 404 `not_found`, as an unknown path, whatever the token: no run, harness, other sandbox, bridge, connector, model, plugin, file, Google or remote route, and no `POST /v1/sandbox/choice/settings-changed`. Its choice shall list native `srt` alone, with srt's trust canary, from the setting saved in the profile, and its sandbox shall open no session but the canary's. Its risky inbox answers shall wait on its own approval desk, as the full host's do (`agent-host.approval-desk-gate`). It shall take no profile lock and sweep nothing. Its workspaces are the `--sweep-root`s and the folders the shell names later (requirement `agent-host.opened-workspaces`). It shall check every request as the full host does: loopback `Host`, no `Origin`, and its own launch token.

## Examples

- Given a host started with `--messaging-only` and a workspace,
  when Studio asks `POST /v1/paperclip/connections` for it with the token,
  then it answers 200 with the workspace's connections.
- Given the same host,
  when a caller with the token asks to start a harness run, open a sandbox session or open a bridge,
  then each answers 404 `not_found` and nothing starts.
- Given the same host,
  when Studio's shell asks `GET /v1/sandbox/choice` with the token,
  then it answers 200 with a choice whose only backend is `srt`;
  and `POST /v1/sandbox/choice/settings-changed` answers 404 `not_found`.
- Given the messaging's routes gain one under another path,
  when the host starts with `--messaging-only`,
  then that route isn't served.

## What it doesn't cover

Which host Studio's shell starts in this mode, and where its transport sends the two prefixes, is the shell's (HAL-18311, PR 1). How Studio puts the native choice together with the distro host's is `agent-host-client.sandbox-choice-native`.
