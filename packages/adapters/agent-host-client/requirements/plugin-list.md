# agent-host-client.plugin-list

- Status: active
- Since: unreleased
- Source: HAL-13187; row P8 on HAL-11945; the host's side is `agent-host.plugin-list`

When Studio asks for the added plugins, the agent host client shall ask the agent host with no body and answer its list of plugins, each with its id and whether it is trusted. It shall accept only `{ plugins }` whose items hold exactly a string `id` and a boolean `trusted`, and fail with `answer_invalid` for anything else; a refusal shall keep the host's kind.

## Examples

- Given a host with Acme trusted and Zeta not,
  when Studio asks,
  then the answer is both, in the host's order, and the request held no body.
- Given an answer whose plugin carries a path, or whose `trusted` isn't a boolean,
  when Studio reads it,
  then it fails with `answer_invalid`.
- Given a host that serves no list (the shipped single executable answers 404),
  when Studio asks,
  then it fails with the host's kind.
