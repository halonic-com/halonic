# action-send-tauri.paperclip-sign-in

- Status: active
- Since: unreleased
- Source: task HAL-20275; Liam's plan OK on HAL-21262 (option 1 and its conditions); architecture note on HAL-17491, section 6.8 and row C1

When `signIn("paperclip", connection)` runs, the Tauri action sender shall call the shell's `action_paperclip_sign_in` with `{ connection }` and nothing else, open no code channel, and read the answer as it reads `action_sign_in`'s. If `signIn("paperclip")` runs without a connection, then the sender shall reject with an error and send nothing to the shell, so a caller that forgot the connection never gets a quiet `signed-out`. The sender shall ignore `connection` for every other service.

## Examples

- Given the keychain connection `paperclip-acme`,
  when `signIn("paperclip", "paperclip-acme")` runs,
  then the shell gets `action_paperclip_sign_in` with `{ connection: "paperclip-acme" }`.
- Given no connection,
  when `signIn("paperclip")` runs,
  then it rejects and the shell gets no call.
- Given `signIn("github", "paperclip-acme")`,
  when it runs,
  then the shell gets `action_sign_in` with only `{ service, code }`.
