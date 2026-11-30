# paperclip-client.risky-reach-denied

- Status: active
- Since: unreleased
- Source: Julian's security review of #6980 (HAL-21241), minor 3; task HAL-21249; Liam's plan OK on HAL-21476 (option A: the approve is refused); the allow-list on Liam's plan OK on HAL-22006; key-shaped bound secrets and plain settings on Liam's plan OK on HAL-22020, from Julian's security review of #7245

The Paperclip provider shall check every name an item's `reach` reads (`paperclip-client.risky-reach`), in any case, by one rule: a key binds a secret, and a setting holds a plain value. The provider shall mark as `denied` each variable of a hire's `adapterConfig.env` or an agent join's `agentDefaultsPayload.env` that binds a secret under a name that isn't key-shaped (`action-catalog.agent-variable-check`), or that holds a plain value under a name that is key-shaped or isn't allowed, which includes every name on row C5's deny list (`action-catalog.denied-variable-check`), and shall name those variables before the others. The provider shall mark a binding proposal's or a proposal card's secret `denied` when the last part of its `configPath`, as Paperclip sent it, isn't key-shaped, so the plain settings don't apply there and a name on the deny list is denied too. If such an `env` is present but not a set of names with values, if a denied variable is left out all the same, or if a denied `configPath` comes with no secret's name to show, then the provider shall mark the `reach` `envUnreadable`, so the approve fails closed.

## Examples

- Given a binding proposal with `configPath: env.NODE_OPTIONS`,
  when it is read,
  then its secret is `denied` and its `reach` is denied.
- Given a hire whose `adapterConfig.env` holds a plain `LD_PRELOAD` and 120 other variables,
  when it is read,
  then `LD_PRELOAD` is named first, as `denied`.
- Given a hire whose `adapterConfig.env` is a string or a list,
  when it is read,
  then its `reach` is `envUnreadable`.
- Given a hire whose `adapterConfig.env` holds a plain `ACME_REGION`,
  when it is read,
  then `ACME_REGION` is `denied` and its `reach` is denied.
- Given a hire whose `adapterConfig.env` binds a secret to `PAPERCLIP_API_KEY`,
  when it is read,
  then `PAPERCLIP_API_KEY` is `denied`.
- Given a hire whose `adapterConfig.env` binds a secret to `ACME_API_KEY` and holds a plain `TZ` and `LOG_LEVEL`,
  when it is read,
  then none of them is `denied`.
- Given a binding proposal or a proposal card with `configPath: env.ACME_REGION`, `env.TZ` or `env.ACME_TOKENS`,
  when it is read,
  then its secret is `denied` and its `reach` is denied.
- Given a hire whose `adapterConfig.env` binds a secret to `LC_ALL`,
  when it is read,
  then `LC_ALL` is `denied`, since some tools print a setting they can't use.
- Given a hire whose `adapterConfig.env` holds a plain `OPENAI_API_KEY`, or a join whose defaults hold a plain `ACME_TOKEN`,
  when it is read,
  then that variable is `denied`: a key is bound from Secrets, never written into a hire.
- Given an agent join whose `agentDefaultsPayload.env` binds a secret to `ACME_TOKEN` and holds a plain `ACME_REGION`,
  when it is read,
  then `ACME_REGION` is named first, as `denied`.
