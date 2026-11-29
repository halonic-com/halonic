# services.shell-sandbox-choice-native

- Status: draft
- Since: unreleased
- Source: HAL-21778; the shell's side is `apps/studio/src-tauri/requirements/sandbox-choice-native.md`

While the Studio runs in the desktop shell, the agent host transport shall ask for the native sandbox choice only through the shell's `agent_host_sandbox_choice_native` command, with no arguments, and shall return the host's answer the shell passes back, or `null` when the shell answers `null`. A refusal from the shell shall reject as `services.agent-host-transport` says, with the shell's kind, and an answer that is neither `null` nor `{ status, body }` shall reject with `answer_invalid`.

## Examples

- Given the shell answers `{ status: 200, body }`,
  when the page asks for the native choice,
  then it gets that answer.
- Given the shell answers `null`,
  when the page asks for the native choice,
  then it gets `null`.
