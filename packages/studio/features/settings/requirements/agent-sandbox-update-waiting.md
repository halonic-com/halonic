# settings.agent-sandbox-update-waiting

- Status: draft
- Since: unreleased
- Source: HAL-20594 (plan HAL-20583, design 5); `services.shell-runtime-update`, `studio.src-tauri.runtime-update-waiting`

When Settings › Agent sandbox opens over a sandbox whose runtime update waits, it shall show a warning Callout with **Retry**: "Sandbox update waiting. Agents run on the current sandbox until it updates." when the sandbox started on its current runtime, and "Sandbox update waiting. Agents can't run until the sandbox updates." when that runtime is below the lowest the app starts on. Reading whether it waits shall start nothing, and a host that can't say, or answers that nothing waits, shall show no Callout. A press of **Retry** shall run the update again, reading "Retrying…" until it ends. When it updated, the Callout shall go, the live region shall say "Sandbox updated.", and the section shall check the sandbox again. When it still waits, or the retry fails, the Callout shall stay with its line and **Retry**, and the live region shall say "Sandbox update still waiting."; a failure shall go to the console.

## Examples

- Given the last start couldn't update the runtime and started the sandbox on its current one,
  when the section opens,
  then it shows "Sandbox update waiting. Agents run on the current sandbox until it updates." with **Retry**.
- Given the sandbox's runtime is below the lowest the app starts on,
  when **Retry** updates it,
  then the Callout goes, "Sandbox updated." is said, and the section checks the sandbox again.
