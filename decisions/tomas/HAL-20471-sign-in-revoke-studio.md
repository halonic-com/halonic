# Decision: a test sign-in's revoke names the sign-in, and says when another sign-in replaced its key

- Approval: /HAL/issues/HAL-21431 (Liam approved the HAL-20471 plan with conditions)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:K/7FGWyMbyEFBeNVFJgbLSAe1b6bh1HhbZtV4RuyYSjGKWjITjdA107kRtFvugMTVR9mcB/WnQwwhl0h35I0CQ==

A test sign-in's revoke used Disconnect, which revokes whatever key the agent
host holds for the connection at that moment. It now names the sign-in, so it
revokes only the key that sign-in made (`agent-host.paperclip-sign-in-revoke`,
the route in the pull request below this one).

- `services.service-sign-in`: `revokeTest` calls the host's revoke with the
  sign-in's ID instead of Disconnect. When another sign-in replaced the test
  key first, it answers the new `SignInRevoke` outcome `key-changed`, revokes
  and deletes nothing, and the later sign-in keeps its key. A revoked answer is
  no longer checked against the connection's row again, because a sign-in that
  lands after the revoke may list the row signed in. The requirement's
  sentence on revoking gains this case and an example.
- `ports.service-sign-in`: `SignInRevoke` gains `key-changed`; the port's
  surface is unchanged.
- The stepper says so in a new line, as the copy check on HAL-21444 worded
  it: "Another sign-in replaced the test key on this computer, so it wasn't
  revoked. Paperclip accepts the test key until it expires; the other sign-in
  keeps working."
- `studio.src-tauri.paperclip-sign-in-revoke` (new): the shell sends the
  revoke in the connection's keep turn and deletes the keychain entry as
  Disconnect does, unless the host answers `key-changed`.
- `agent-host-client.paperclip-sign-in-revoke` (new): the client's call.

No test or `expect` was removed. The tests that stub the agent host's
Disconnect also stub its new revoke.

## Covers

- services.service-sign-in
