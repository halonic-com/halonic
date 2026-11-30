# Decision: a hire's and a join's variables need a key-shaped name or a plain setting

- Approval: Liam's plan OK on HAL-22006 (row C5 option B, from Liam's call on HAL-21995)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:Hw18zkqBtJlcXCGJmsqTGYhVYloiblAQJnG98oiUGg1i3wQelpQoPJFjajLkijZYIZP86t8Z4opp74J+wk4vDg==

## What changes

`paperclip-client.risky-reach-denied` now also marks a variable of a hire's `adapterConfig.env` or
an agent join's `agentDefaultsPayload.env` as `denied` when the new
`action-catalog.agent-variable-check` doesn't allow it: the name must end like a key (`_KEY`,
`_KEY_ID`, `_TOKEN`, `_SECRET`, `_PASSWORD`, `_PAT`) or be one of `TZ`, `LANG`, `LC_ALL`,
`LOG_LEVEL`, `NO_COLOR`, `FORCE_COLOR` or `CI`, and still not be on row C5's deny list. So
approving a hire or a join that sets any other variable is refused. A secret binding's
`configPath` keeps the deny list only.

These existing tests change their invented filler names to allowed ones, so each keeps checking
what it checked before; no case or assertion is removed:

- `packages/adapters/paperclip-client/src/risky-reach.test.ts`, "names a hire's agent, adapter and
  variables, with which bind a secret": `ACME_REGION` becomes `LOG_LEVEL` and `ACME_LEGACY`
  becomes `ACME_LEGACY_TOKEN` (the same file's value test reads them through `hireEnv()`).
- the same file, "shows a name on one line, cuts a long one, and counts variables it leaves out":
  the 120 fillers `ACME_<n>` become `ACME_<n>_TOKEN`.
- the same file, "counts a binding of a type it doesn't know, or of no type, as binding a secret":
  `ACME_VAULT` and `ACME_ODD` become `ACME_VAULT_KEY` and `ACME_ODD_TOKEN`.
- `packages/adapters/paperclip-client/src/risky-reach-denied.test.ts`, "marks a hire's denied
  variables, plain or secret, and names them first": the fillers `ACME_<n>` become
  `ACME_<n>_TOKEN`, so the third name it expects is `ACME_0_TOKEN`.

## Why

Every review round of row C5 found a new kind of variable that the deny list missed: config,
wrapper, flag, toolchain and start-up variables. An allow-list of key endings plus a short list
of plain settings ends that, as `paperclip.bind-secret@1`'s variable did on HAL-21261; the deny
list stays as the second check, so a key-shaped name such as `PAPERCLIP_API_KEY` is still refused.

## Covers

- paperclip-client.risky-reach-denied
- packages/adapters/paperclip-client/src/risky-reach.test.ts
- packages/adapters/paperclip-client/src/risky-reach-denied.test.ts
