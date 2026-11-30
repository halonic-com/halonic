# Decision: github.create-repository@2 checks the ruleset, and a call can't share a placeholder's name with a text body field

- Approval: HAL-22378 (plan D1–D3 with Liam's conditions) and HAL-22383 (option A, `@2` in place), on Paperclip task HAL-21212
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:5aZepELo4VQk4ENevBiaGvzCxM6soWQ0WXJDCK7QPzdV2MvaXSntAwoI2vJQA568KBpW+VpP6MH/WJdVAwLsBQ==

Follow-ups from the reviews of #6974. A `check` gets a `find`, so it can read one item of a list answer, and
`github.create-repository` checks after the ruleset step that an active ruleset `main` for branches was saved.
`routesOf` and the shell's route list refuse a call whose path placeholder has the same name as a text body field,
since the page sends the two values apart.

`@1` replaced in place, never released (`Since: unreleased`). Catalog discovery takes one file per id, so the two
versions can't ship side by side. The existing recordings are kept, with one rulesets answer added to the full run.

## Covers

- action-steppers.call-target
- action-catalog.github-create-repository
- packages/core/action-steppers/src/golden/check-find-cases.json
