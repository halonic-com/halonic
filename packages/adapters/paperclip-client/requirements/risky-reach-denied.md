# paperclip-client.risky-reach-denied

- Status: active
- Since: unreleased
- Source: Julian's security review of #6980 (HAL-21241), minor 3; task HAL-21249; Liam's plan OK on HAL-21476 (option A: the approve is refused); the allow-list on Liam's plan OK on HAL-22006

The Paperclip provider shall check every name an item's `reach` reads (`paperclip-client.risky-reach`) against row C5's deny list (`action-catalog.denied-variable-check`), in any case: it shall mark each variable of a hire's `adapterConfig.env` or an agent join's `agentDefaultsPayload.env` that is on the list or not allowed (`action-catalog.agent-variable-check`) as `denied`, plain or binding a secret, and name those variables before the others, and it shall mark a binding proposal's or a proposal card's secret `denied` when the last part of its `configPath`, as Paperclip sent it, is on the list. If such an `env` is present but not a set of names with values, if a denied variable is left out all the same, or if a denied `configPath` comes with no secret's name to show, then the provider shall mark the `reach` `envUnreadable`, so the approve fails closed.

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
- Given a hire whose `adapterConfig.env` holds `ACME_API_KEY`, `TZ` and `LOG_LEVEL`,
  when it is read,
  then none of them is `denied`.
- Given an agent join whose `agentDefaultsPayload.env` holds `ACME_TOKEN` and `ACME_REGION`,
  when it is read,
  then `ACME_REGION` is named first, as `denied`.
