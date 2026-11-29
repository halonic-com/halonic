# studio.src-tauri.paperclip-sign-in-revoke

- Status: draft
- Since: unreleased
- Source: HAL-20471 (Liam's approval of the plan on HAL-21431); `studio.src-tauri.paperclip-key-keep`, `agent-host.paperclip-sign-in-revoke`

When the page calls `agent_host_request` with `POST /v1/paperclip/sign-in/revoke` and a connection, the shell shall send the call to the agent host itself while it holds that connection's turn to keep a key, so no keep of the same keychain token, in any spelling of its name, writes it meanwhile. When the host has answered, also when it refused or couldn't be asked, the shell shall delete the connection's keychain token `paperclip-<connection>`, as for Disconnect, and only then pass on the host's answer, without a top-level `key` field, or its refusal. When the host answers `200` with the outcome `key-changed`, the shell shall leave the token as it is, as it holds the key of a later sign-in. If the keychain refuses the delete, then the page shall get a `keychain` refusal.

## Examples

- Given the keychain token `paperclip-acme`,
  when the page revokes a test sign-in and the host answers `revoked`, `not-revoked` or can't be asked,
  then the token is gone and the page gets the host's answer or refusal.
- Given the keychain token `paperclip-acme`, which a later sign-in wrote,
  when the page revokes the test sign-in and the host answers `key-changed`,
  then the token is unchanged and the page gets `key-changed`.
- Given a revoke the host hasn't answered yet,
  when a sign-in for `Acme` is approved and its keep wants the token,
  then that keep waits until the revoke's answer is handled.
