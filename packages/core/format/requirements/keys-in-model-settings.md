# format.keys-in-model-settings

- Status: active
- Since: unreleased
- Source: HAL-21373 (from the review of HAL-21369), widened by HAL-21957; words are those of `format.keys-in-values`

When `parseFile` reads a provider file, the format shall check its `baseUrl` for a key: anywhere in it by the known key formats `findSecretShape` finds; as a password before its host (`user:password@`) that looks like a key; and in each value of its query and its fragment, split on `&` and `;`, under its parameter's name. There `key`, `code`, every name ending in `-key` or `_key` (such as `subscription-key`), and every credential name of `format.keys-in-values` count as credential names, and a value counts only when it looks like a key, as `format.keys-in-values` tests it. A `baseUrl` that holds a key shall fail once, with the error `value-looks-like-key` at `baseUrl`, and the message of a provider option, which never repeats the text.

When `parseFile` reads `models.yaml`, the format shall check every text in each alias's `params`, its `extra` map included, as `format.keys-in-values` checks a provider's `options`, and report each key at its own path under `aliases.<name>.params` with the message of a provider option.

When `parseFile` reads an agent or `workspace.yaml`, the format shall check every text in the agent's `params` and in the workspace's `assistant.params` in the same way, and report each key at its own path with the message of a provider option.

## Examples

- Given a provider with `baseUrl: https://models.example.com/v1?key=<32 key characters>`, when it is parsed, then it fails with `value-looks-like-key` at `baseUrl` and the message points to the provider's `secret`.
- Given a provider with `baseUrl: https://acme.openai.azure.com/openai?api-version=2024-10-01`, when it is parsed, then it passes.
- Given an alias with `params: { extra: { apiKey: sk-… } }`, when it is parsed, then it fails at `aliases.<name>.params.extra.apiKey`.
- Given a provider with `baseUrl: https://gateway:<32 key characters>@models.example.com/v1`, `?subscription-key=<32 hex characters>`, `?code=<key>`, `?mode=fast;key=<key>` or `#key=<key>`, when it is parsed, then it fails with `value-looks-like-key` at `baseUrl`.
- Given a provider with `baseUrl` `?code=abc`, `https://gateway@models.example.com/v1`, a short password such as `ops:pw` (which trust refuses with its own words), or `#section`, when it is parsed, then it passes.
- Given an agent with `params: { extra: { apiKey: sk-… } }`, when it is parsed, then it fails at `params.extra.apiKey`; given a workspace with the same under `assistant.params`, at `assistant.params.extra.apiKey`.
