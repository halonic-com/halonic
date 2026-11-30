# Decision: the Inbox's sandbox setup sources leave the renderer-free exceptions

- Approval: a change to `tooling/check/renderer-free-exceptions.json` is a change to the guard; Liam approves this note in his review of the pull request
- Kind: internal
- Task: HAL-21562

## What changes

`tooling/check/renderer-free-exceptions.json` loses the Inbox's two sandbox setup sources, which no longer
import React. The list only shrinks: the `renderer-free` rule fails on an entry for a use the file no longer
has, so the entries leave in the same pull request as the code.

## Why

Renderer prep 3a (HAL-21562, plan HAL-21548) boots the Inbox in Node with no `react` or `react-dom` loaded.
The React-free entry points it uses (`./service-keys`, `./announcer`, `./waiting-time`) are allowed by the
pull request below this one, `elena/HAL-21562-check-rules`, with its own note.

## Covers

- tooling/check/
