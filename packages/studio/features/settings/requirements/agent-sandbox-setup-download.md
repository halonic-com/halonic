# settings.agent-sandbox-setup-download

- Status: draft
- Since: unreleased
- Source: HAL-20593 (plan HAL-20583, design 4: setup downloads the sandbox parts); `studio.sandbox-wsl-setup-through-shell`, `studio.src-tauri.sandbox-wsl-setup-command`

When the sandbox's setup downloads the sandbox first, as the WSL setup does, Settings › Agent sandbox shall show "Downloading the agent sandbox…" with how much is in, in whole megabytes ("12 of 80 MB"), followed by "Setting up the agent sandbox…" as the next step, until the setup itself runs. While the download moves, the setup's time limit shall count from its last step. A download that fails, offline among others, shall end on the failure Callout with **Try again**. While the computer has no connection, the hint under **Set up the sandbox** shall be "You're offline. The setup downloads the sandbox, so it needs an internet connection.", and on the sandbox choice the Sandbox in WSL card shall warn "You're offline. Setting this up downloads the sandbox, so it needs an internet connection." A setup that downloads nothing, such as the native sandbox, and the other cards shall stay as they are, online or not.

## Examples

- Given the WSL setup has 12,000,000 of 80,000,000 bytes of the image,
  then the section shows "Downloading the agent sandbox…" with "12 of 80 MB", and "Setting up the agent sandbox…" waiting.
- Given the computer is offline and the WSL setup needs setting up,
  then the hint under **Set up the sandbox** says it needs an internet connection; a press still runs the setup, which ends on the Callout with **Try again**.
- Given the native sandbox needs setting up and the computer is offline,
  then the hint is "Windows asks for administrator rights once.", as online.
