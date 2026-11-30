# Decision: an agent's and a workspace's params, and more of a baseUrl, are checked for a pasted key

- Approval: Liam approved the plan on HAL-21957 (with HAL-21947 in the same PR), after Julian's
  security review of #7215 (HAL-21373); Liam signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:qDN2J9sKgHrNfoAmaBgvtFPwcrRW8iYg/lbN8do2p+vEq1loR9mKpuhQeDnxVN1KCjfpaYxlAMXPzdvnZCcrBA==
- Task: HAL-21957

## What changes

- Requirement `format.keys-in-model-settings` (still `Since: unreleased`) widens its `baseUrl`
  check: a password before the host that looks like a key; `code`, `subscription-key` and every
  name ending in `-key` or `_key`, counted only when the value looks like a key; the query split on
  `;` as well as `&`; the fragment's pairs; and names and values percent-decoded first
  (HAL-21947). A short password such as `ops:pw` stays with trust's own refusal (HAL-5569).
- The same requirement adds an agent's `params` and `workspace.yaml`'s `assistant.params`,
  checked like a models alias's `params`, with the provider-option message.

Why: both params maps reach the provider and a cloud snapshot's run-definitions index, and the
`baseUrl` forms above slipped past the check in Julian's throwaway tests.

## Tests

No requirement was retired and no test was skipped or deleted. Each new refusal started as a test
that failed before the fix, with fake keys built while the test runs. Pass tests cover
`?api-version=2024-10-01`, `?code=abc`, `user@host`, `ops:pw`, `#section` and plain params.

## Covers

- format.keys-in-model-settings
- packages/core/format/requirements/keys-in-model-settings.md
