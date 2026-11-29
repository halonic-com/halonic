# agent-host.paperclip-sign-in-revoke

- Status: active
- Since: unreleased
- Source: HAL-20471 (Liam's approval of the plan on HAL-21431); `agent-host.paperclip-key`, `agent-host.paperclip-sign-in`

When Studio sends `POST /v1/paperclip/sign-in/revoke` with a workspace, a connection and a sign-in's ID, the agent host shall revoke the key it holds for that workspace's connection only when that sign-in made the key. It shall take that key out of its memory in the same step as the check, then ask Paperclip to revoke it, forget it and delete the source's cache, in that workspace and every other one that holds the same key as Disconnect does, and answer `revoked`, or `not-revoked` when Paperclip didn't revoke it. When the key held for that workspace's connection was made by another sign-in, was handed back from Studio's keychain, or isn't there, the agent host shall change nothing, send nothing and answer `key-changed`, the same answer in each case. A sign-in that stores a key while the revoke waits for Paperclip shall keep its key, and Paperclip shall get only the revoked sign-in's key. While the workspace's messaging engine is a server, the route shall answer 409 `server_engine`.

## Examples

- Given sign-in A stored the key for `halonic`,
  when Studio revokes sign-in A,
  then Paperclip gets A's key at `/api/cli-auth/revoke-current`, the host holds no key for `halonic`, and the answer is `revoked`.
- Given sign-in A stored a key for `halonic` and sign-in B stored another one after it,
  when Studio revokes sign-in A,
  then nothing is sent, B's key stays held, and the answer is `key-changed`.
- Given sign-in A stored the key for `halonic` in one workspace,
  when Studio revokes sign-in A for `halonic` in another workspace,
  then nothing is sent, A's key stays held, and the answer is `key-changed`.
- Given Studio revokes sign-in A and Paperclip hasn't answered yet,
  when sign-in B stores a key for `halonic`,
  then once Paperclip answers, B's key is still held and Paperclip got only A's key.
