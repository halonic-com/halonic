# studio.src-tauri.sandbox-choice-native

- Status: draft
- Since: unreleased
- Source: HAL-21778 (Settings › Agent sandbox's Other options, HAL-21478); Liam's plan approval on HAL-21778

When the page calls `agent_host_sandbox_choice_native`, the shell shall answer the status and body of `GET /v1/sandbox/choice` from the messaging host beside it (requirement `agent-host-messaging`), starting that host when none runs, whether or not the harnesses' host runs or answers. Where no messaging host is wanted, it shall answer `null` and start no host. The page's own `GET /v1/sandbox/choice` through `agent_host_request` shall still go to the harnesses' host.

## Examples

- Given Windows with no saved sandbox choice, and the host in Halonic's WSL distro not started,
  when the page calls `agent_host_sandbox_choice_native`,
  then the shell starts the messaging host, answers its choice, and doesn't start the host in the distro.
- Given Windows with a saved choice of `srt`, or Linux, or macOS,
  when the page calls `agent_host_sandbox_choice_native`,
  then it answers `null` and starts no host.

## What it doesn't cover

What the messaging host's choice lists is `agent-host.messaging-only`. How the page puts it together with the harnesses' host's choice is `agent-host-client.sandbox-choice-native`.
