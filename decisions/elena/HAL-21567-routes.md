# Decision: the app boundary spec gains routes and the navigation view

- Task: HAL-21567
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21567 (Liam's OK on the plan, 30 Nov 2026, comment 34adfd58)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:HtHjVuEX5lRimIrpvlpEPAP/eV3HGLsg+9xJi68sVIAHVF5sGvcFSFABCkedC+/+L80e4XK5dd98YnszEWHsDg==

## What changes

`packages/core/app/spec/app.schema.json` gains `$defs.route` (`{ view, params }`, string params
only) and `$defs.navigationView` (`{ route, canGoBack, canGoForward }`) for the new `nav.*`
commands and the `nav.changed` event. The change is additive: no existing definition changes or
goes away, so the `$id` stays v1 and every message that passed before still passes.

No test was weakened or removed.

## Why

Navigation becomes plain data that crosses the HAL-21561 boundary, so a second renderer can
drive it by commands (plan HAL-21548, row 4a). The boundary spec has to describe those messages.

## Covers

- packages/core/app/spec/app.schema.json
