# settings.agent-sandbox-update-waiting

- Status: active
- Since: unreleased
- Source: HAL-20594 (plan HAL-20583, design 5); `services.shell-runtime-update`, `studio.src-tauri.runtime-update-waiting`

When Settings › Agent sandbox opens over a sandbox whose runtime update waits, it shall show a warning Callout with **Try again**: "The sandbox hasn't updated yet. Agents run on its current version until it does." when the sandbox started on its current runtime, and "The sandbox hasn't updated yet. Agents can't run until it does." when that runtime is below the lowest the app starts on. Reading whether it waits shall start nothing, and a host that can't say, or answers that nothing waits, shall show no Callout. A press of **Try again** shall run the update again, reading "Updating…" until it ends. When it updated, the Callout shall go, the focus shall move from **Try again** to the section's heading, the live region shall say "Sandbox updated.", and the section shall check the sandbox again. When it still waits, or the retry fails, the Callout shall stay with its line and **Try again**, and the live region shall say "The sandbox still hasn't updated."; a failure shall go to the console.

## Examples

- Given the last start couldn't update the runtime and started the sandbox on its current one,
  when the section opens,
  then it shows "The sandbox hasn't updated yet. Agents run on its current version until it does." with **Try again**.
- Given the sandbox's runtime is below the lowest the app starts on,
  when **Try again** updates it,
  then the Callout goes, the focus moves to the section's heading, "Sandbox updated." is said, and the section checks the sandbox again.
