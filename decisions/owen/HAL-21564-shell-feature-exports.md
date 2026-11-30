# Decision: a feature's shared components go through its `./ui` entry

- Task: HAL-21564 (renderer prep row 3c of the plan on HAL-21548)
- Approval: HAL-21564, Liam chose this on the task (option a, named `./ui`) and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:x8fe+0PGYSwR9zIw9MnU5MSkF8JKIUqxQo++aCW6W7+cFsMlNaC94+g9obIUdh5AgNpKZn/vJlz1iLvUwDitDw==

## What changes

- `tooling/check/policy.json`: `@halonicjs/studio-feature-agents` gets the extra export `./ui`.
- `tooling/check/src/rules/layers.ts`: a feature may import another feature's `./ui`, next to
  `./api` and `./service-keys`. A test in `tooling/check/src/test/layers.test.ts` covers it.
- Agents' `TryItChangesLine` and `ConfirmAgainCallouts` move from `./api` to `./ui`; Workflows
  imports them from there.

**Trust:** neither file is a trust root. The layers rule still bans deep imports between features;
`./ui` is one more named entry, and a package only has it when its `exports` declare it.

## Why

`./api` is what `feature.ts` and the headless app load, so it must stay React-free. Shared
components need their own entry. A general `./ui` name means the next shared component needs no
new guard change.

## Tests

No test was skipped or weakened. One layers test is added.

## Covers

- tooling/check/
- tooling/check/policy.json
- tooling/check/src/rules/layers.ts
- tooling/check/src/test/layers.test.ts
