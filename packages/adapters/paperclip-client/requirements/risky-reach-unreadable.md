# paperclip-client.risky-reach-unreadable

- Status: active
- Since: unreleased
- Source: Liam's review of #7077 (HAL-21249), minor and nit; task HAL-21502

If a binding proposal's or a proposal card's `configPath` is missing or isn't exactly `env.` followed by one variable name (ASCII letters, digits and `_`, not starting with a digit), if a hire's `adapterConfig` is present but isn't an object (`null` included), or if an agent join's `agentDefaultsPayload` is present but is neither an object nor `null`, then the Paperclip provider shall mark the item's `reach` `envUnreadable`, so the approve fails closed (`paperclip-client.risky-reach-denied`), since it can't tell which variable the approve sets. An agent join's `agentDefaultsPayload: null`, which Paperclip sends for a join that brought no defaults, shall set no variables, like a missing field.

## Examples

- Given a binding proposal with `configPath: env[NODE_OPTIONS]` or `adapterConfig.env.NODE_OPTIONS`,
  when it is read,
  then its `reach` is `envUnreadable` and the approve is refused.
- Given a proposal card with `configPath: env.` or `env.ACME.TOKEN`,
  when it is read,
  then its `reach` is `envUnreadable`.
- Given a hire whose `adapterConfig` is a string, a list or `null`,
  when it is read,
  then its `reach` is `envUnreadable`.
- Given an agent join whose `agentDefaultsPayload` is a string,
  when it is read,
  then its `reach` is `envUnreadable`.
- Given an agent join whose `agentDefaultsPayload` is `null`, as Paperclip sends a join accepted without defaults,
  when it is read,
  then its `reach` names the agent and no variables, and isn't denied.
