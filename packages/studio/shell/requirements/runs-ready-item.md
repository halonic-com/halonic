# shell.runs-ready-item

- Status: active
- Since: unreleased
- Source: HAL-21485 (load time D, the board's decision on HAL-21469, 29 Nov); Sofia's design and copy check on HAL-21881; the accessibility check on HAL-22048 (HAL-22052)

While a workspace is open in the desktop app and Halonic's start is still waiting, the agent host not yet started, the status bar shall show, from 2 seconds of waiting and before the items features added, one item: a still dot in the running colour, "Getting runs ready…" and the time waited, such as "14 s", the shell's seconds. The item shall have no spinner and no button; it shall be a Tab stop so the keyboard reaches its tooltip. Its tooltip, shown on hover and on keyboard focus and hidden by Escape, and its description for a screen reader, shall be "You can work on files now. Runs and the assistant start once this is done." While the frame's line says "Starting the engine…", the item shall not show. When the start is ready after the item showed, a polite announcement shall say "Runs and the assistant are ready." once, and the item shall go; a start that is ready before the item showed shall say nothing. When the start fails, the item shall go and say nothing, and the workspace's own engine error shall stay as it is. A served browser and a phone shall not show the item.

## Examples

- Given a workspace is open and the shell answers `starting` in the phase `wsl_ready` at 1 second,
  then the status bar shows no "Getting runs ready…".
- Given a workspace is open and the shell answers `starting` in the phase `wsl_ready` at 14 seconds,
  then the status bar's first item reads "Getting runs ready…" and "14 s", and its tooltip reads "You can work on files now. Runs and the assistant start once this is done."
- Given the item shows,
  when Tab reaches it,
  then its tooltip shows, and Escape hides it.
- Given the frame's line says "Starting the engine…",
  when the shell answers `starting` at 5 seconds,
  then the status bar shows no "Getting runs ready…".
- Given the item showed,
  when the shell answers `ready`,
  then the item goes and a screen reader hears "Runs and the assistant are ready." once.
- Given the item showed,
  when the shell answers `failed` with `timed_out`,
  then the item goes and nothing is said.
