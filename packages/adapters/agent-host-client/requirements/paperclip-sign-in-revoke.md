# agent-host-client.paperclip-sign-in-revoke

- Status: active
- Since: unreleased
- Source: HAL-20471 (Liam's approval of the plan on HAL-21431); `agent-host.paperclip-sign-in-revoke`, `studio.src-tauri.paperclip-sign-in-revoke`

The Paperclip key stand-in shall offer `revokeSignIn` with the workspace's path, the connection's name and the sign-in's ID, ask the host's `POST /v1/paperclip/sign-in/revoke` with those three, and answer the host's outcome: `revoked`, `not-revoked` or `key-changed`. It shall fail on any other outcome, and with the host's kind and status when the host refuses.

## Examples

- Given a host that answers `key-changed`,
  when Studio revokes sign-in `sign-in-1` of `halonic` in `/work/acme`,
  then the host got those three, and the answer is `key-changed`.
- Given a host that refuses with `409 server_engine`,
  when Studio revokes a sign-in,
  then the call fails with that kind and status.
