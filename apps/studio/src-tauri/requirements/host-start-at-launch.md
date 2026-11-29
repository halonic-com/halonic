# studio.src-tauri.host-start-at-launch

- Status: draft
- Since: unreleased
- Source: HAL-21485 (load time option D, the board's decision on HAL-21469)

When the app launches for an ordinary start, the shell shall start the agent host the sandbox choice asks for, off the main thread, without waiting for the page to call `engine_ready`. A start at login (`--background`) shall not start it this way. How the start went shall be kept for `start_status` as for any start. When the page then calls `engine_ready`, the shell shall use the host that runs, or start it as before when the start at launch failed or the host has exited. The `ready` timing line shall be written once per page load: when a host started before the page loaded, it counts from the page's load until `engine_ready` finds the host running.

## Examples

- Given a host that starts,
  when the app launches and the page hasn't called `engine_ready`,
  then the host starts.
- Given a host that started at launch,
  when the page loads and calls `engine_ready`, and then `start_status`,
  then the state is `ready` and the phase `host_started`, and no second host starts.
