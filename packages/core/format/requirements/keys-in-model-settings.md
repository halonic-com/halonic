# format.keys-in-model-settings

- Status: active
- Since: unreleased
- Source: HAL-21373 (from the review of HAL-21369); words are those of `format.keys-in-values`

When `parseFile` reads a provider file, the format shall check its `baseUrl` for a key: anywhere in it by the known key formats `findSecretShape` finds, and in each query value under its parameter's name, where `key`, `api_key`, `token`, `access_token` and every credential name of `format.keys-in-values` count as credential names. A `baseUrl` that holds a key shall fail once, with the error `value-looks-like-key` at `baseUrl`, and the message of a provider option, which never repeats the text.

When `parseFile` reads `models.yaml`, the format shall check every text in each alias's `params`, its `extra` map included, as `format.keys-in-values` checks a provider's `options`, and report each key at its own path under `aliases.<name>.params` with the message of a provider option.

## Examples

- Given a provider with `baseUrl: https://models.example.com/v1?key=<32 key characters>`, when it is parsed, then it fails with `value-looks-like-key` at `baseUrl` and the message points to the provider's `secret`.
- Given a provider with `baseUrl: https://acme.openai.azure.com/openai?api-version=2024-10-01`, when it is parsed, then it passes.
- Given an alias with `params: { extra: { apiKey: sk-… } }`, when it is parsed, then it fails at `aliases.<name>.params.extra.apiKey`.
