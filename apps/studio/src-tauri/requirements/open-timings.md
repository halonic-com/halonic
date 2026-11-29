# studio.src-tauri.open-timings

- Status: draft
- Since: unreleased
- Source: HAL-19531, HAL-21484, HAL-21487

When the agent host has started, the shell shall write one line to `shell.log` naming each step of the start and how many milliseconds it took, and the whole: in Halonic's WSL distro the steps `wsl`, `setup` (the clean-up of import mounts, the runtime and the copy of the sandbox choice, as one step) and `start`, beside the shell the step `start`. Once the host has started in the distro, the shell shall write a second line for what runs after the start: `checks`, `security update` and `checks` again (HAL-21484). When the start becomes ready, the shell shall write how many milliseconds after the page loaded that was. When a window's `engine_open` answers, the shell shall write how many milliseconds the engine took to answer and, when the page's load was noted, how many milliseconds after it the window asked; when it is refused, as when the engine fails or times out, the shell shall write the same, with the refusal's fixed kind (HAL-19599). When the first page has loaded after the shell started, the shell shall write one line with the step `webview` (from the shell's start until the page started loading), the step `page` (until it finished loading) and the whole; a later page, or a page in another window, shall write no such line (HAL-21487). A timing line shall hold only step names and whole milliseconds, never a path, a workspace's name or a message.

## Examples

- Given a host in the distro whose `wsl.exe` list took 812 ms and whose start took 4000 ms,
  when the host has started,
  then `shell.log` holds a line with `wsl 812 ms` and `start 4000 ms`, and the whole.
- Given a window that asks for its workspace's engine 12 s after the page loaded,
  when the engine answers 3250 ms later,
  then `shell.log` holds `a window's engine answered in 3250 ms, asked 12000 ms after the page loaded`.
- Given a window whose engine open is refused as `engine_failed` after 60000 ms,
  then `shell.log` holds `a window's engine was refused (engine_failed) after 60000 ms`.
- Given a shell whose first page started loading 900 ms after the shell started and finished 300 ms later,
  then `shell.log` holds `the first page loaded after the shell started: webview 900 ms, page 300 ms (1200 ms in all)`, and a reload writes no second line.
