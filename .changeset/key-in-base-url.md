---
"@halonicjs/app-studio": patch
---

A provider file with an API key in its `baseUrl` (such as `?key=…`), or a `models.yaml` alias with one in its `params`, is now refused with the same message as a key in a provider's `options`: store the key as a secret and name it in the provider's `secret`.
