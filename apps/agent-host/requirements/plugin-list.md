# agent-host.plugin-list

- Status: active
- Since: unreleased
- Source: HAL-13187 (split from HAL-11646); row P8 on HAL-11945, the Plugins row's count line on a phone

When Studio asks for the added plugins, the agent host shall answer every plugin folder in the profile, sorted by id, as `{ plugins: [{ id, trusted }] }`, and nothing else: no path and no manifest. A plugin shall be `trusted` only when a person's trust covers what is in its folder now; one that was never trusted, changed since, or can't be read or checked shall not be. No plugins folder yet shall answer no plugins. The route shall start nothing. When the plugins folder can't be listed, the agent host shall answer 500 with no path in the answer and log only the error's name. The agent host shall serve the route only behind the launch token, and only where plugins run (not in the shipped single executable); it shall answer 401 without the token.

## Examples

- Given the plugin Acme, trusted, and the plugin Zeta, never trusted,
  when Studio asks for the added plugins,
  then the answer is `{ plugins: [{ id: "acme", trusted: true }, { id: "zeta", trusted: false }] }`.
- Given Acme, trusted, whose backend changed since,
  when Studio asks,
  then Acme is listed as not trusted.
- Given a profile with no plugins folder yet,
  when Studio asks,
  then the answer is `{ plugins: [] }`.
- Given a plugins folder that can't be listed,
  when Studio asks,
  then the answer is 500 and names no path.
- Given a request without the launch token,
  when it reaches the route,
  then the answer is 401.
