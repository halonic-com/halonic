# Decision: a key binds a secret, a setting holds a plain value

- Approval: Liam's plan OK on HAL-22020, with his yes to refusing a plain value under a key-shaped name
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:V/t1KGnaEWzmbflCJ2a0oQXVqE3ELhK0bBnxCMMuqLEbGXghpq4d9ETVvLKKZpJdoAAm8e0+RCN37wSugtzOAg==

## What changes

Row C5 checks every variable by one rule: a key binds a secret, and a setting holds a plain value.

- `paperclip-client.risky-reach-denied`: a binding proposal's or a proposal card's secret is
  `denied` unless the last part of its `configPath` is key-shaped (the new
  `isKeyShapedVariable`), so `env.ACME_REGION` and `env.TZ` are refused on approve. A variable of a
  hire's or a join's `env` is `denied` when it binds a secret under a name that isn't key-shaped,
  such as `LC_ALL`, or holds a plain value under a key-shaped name, such as `OPENAI_API_KEY`. Plain
  settings with plain values and keys bound to secrets pass as before.
- `action-catalog.agent-variable-check`: it also tells whether a name is key-shaped; a plain
  setting is not.
- `ports.agent-messaging-reach-denied`: `denied` now means "the source refuses it", of which row
  C5's deny list is one case. The port's behaviour doesn't change.
- `paperclip-client.risky-reach`: examples 1, 2 and 5 use names the new rule allows (`LOG_LEVEL`
  for `ACME_REGION` and `ACME_TOKEN`, `ACME_VAULT_KEY` for `ACME_VAULT`). What they check is the
  same.

These existing tests change their invented names or binding types so each keeps checking what it
checked before; no case or assertion is removed:

- `packages/adapters/paperclip-client/src/risky-reach.test.ts`: in `hireEnv()`, the legacy bare
  string `ACME_LEGACY_TOKEN` becomes `TZ`; the join's `ACME_TOKEN` becomes `LOG_LEVEL`; the 120
  fillers `ACME_<n>_TOKEN` become `secret_ref` bindings instead of plain ones.
- `packages/adapters/paperclip-client/src/risky-reach-denied.test.ts`: the 120 fillers become
  `secret_ref` bindings, so the third name it expects binds a secret; the join's `ACME_TOKEN`
  becomes a `secret_ref` binding.
- `packages/core/action-catalog/src/paperclip/agent-variable-check.test.ts`: it writes the 7 plain
  settings out instead of reading `plainAgentSettings`, so a longer list fails it.

## Why

Julian's security review of #7245 found two holes. A secret bound to a plain setting can land in
plain text in the run's output: bash prints `LC_ALL`'s value when it can't use it, and perl prints
`LANG`. A plain value under a key-shaped name lets the asking agent put its own `OPENAI_API_KEY`
into the hired agent and receive that agent's model traffic; a key also doesn't belong as plain
text on an approval card. A bound secret is always a key, so the plain settings never apply to a
binding's `configPath`.

## Covers

- paperclip-client.risky-reach-denied
- paperclip-client.risky-reach
- ports.agent-messaging-reach-denied
- action-catalog.agent-variable-check
- packages/adapters/paperclip-client/src/risky-reach.test.ts
- packages/adapters/paperclip-client/src/risky-reach-denied.test.ts
- packages/core/action-catalog/src/paperclip/agent-variable-check.test.ts
