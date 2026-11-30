# Decision: reword the title-bar example that still names the window tabs

- Task: HAL-21284
- Approval: the task asks for this change (HAL-21284); Liam approves and signs this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:6aTb5A8f6cs4oQAww+4DFTyxlfXKjvMH3CP/DbEVpwNEz1PJRYI304W/8LpiVdL4tpdK2zj5ATl7NLaTvGcRCQ==

## What changes

The `shell.title-bar` example "Given no feature adds a panel window" now ends "then the title bar shows no panel button." It no longer says "after the window tabs": the tabs left the title bar in #6976. The test that verifies it checks the same thing (no panel button, no icon in the `header`); only its title changes.

## Why

The example put the window tabs in the title bar, against the rule on line 7 of the same file and `shell.frame`.

## Covers

- shell.title-bar
- packages/studio/shell/requirements/title-bar.md
- packages/studio/shell/src/panels/panel-window.test.tsx
