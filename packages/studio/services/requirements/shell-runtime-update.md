# services.shell-runtime-update

- Status: active
- Since: unreleased
- Source: HAL-20594 (plan HAL-20583, design 5); the shell's side is `apps/studio/src-tauri/requirements/runtime-update-waiting.md`

While the Studio runs in the desktop shell, the agent host transport shall read whether the sandbox's runtime update waits only through the shell's `agent_host_runtime_update` command, and run **Try again** only through `agent_host_runtime_update_retry`, each with no arguments. It shall return the shell's `{ waiting, hostStopped }`, or `null` when the shell answers `null`. A refusal from the shell shall reject as `services.agent-host-transport` says, and an answer that is neither `null` nor two booleans shall reject with `answer_invalid`.

## Examples

- Given the shell answers `{ waiting: true, hostStopped: false }`,
  when the page reads the runtime's update,
  then it gets that answer.
- Given the shell answers `null`,
  when the page reads the runtime's update,
  then it gets `null`.
- Given the shell answers `{ hostStopped: true }` to **Try again**,
  then the call rejects with `answer_invalid`.
