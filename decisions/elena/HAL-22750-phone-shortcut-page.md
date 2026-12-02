# Decision: a sub-app shown alone opens Studio with the page it was asked for

- Task: HAL-22750
- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22750 (a team decision on a follow-up of the words and a11y check HAL-22747; no board card, HAL-2282 rule)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:QShlwOv8A3jsO1dtYIJZ0KBbccL+UbleGlwwVHysXeVVzAF4i2iIOZOb8F8yqVy0JSd/s7f3paYjBfYmZ5N6Ag==

## What changes

In the served Studio, a sub-app shown alone that opens a page of another sub-app, such as Home
shown alone (`/?app=home`) whose Needs you item opens the Inbox, went to Studio's normal address
and dropped the page, so the person landed on the default view.
It now goes to the normal address with the page's tab key in `?open=<key>`, and Studio opens that
page, as Studio's window does on the desktop.

The requirement `shell.phone-shortcut` adds "with that page open, as Studio's window opens it on
the desktop" to its sentence about the normal address, and gains an example. Its test of that sentence now expects the address with the page;
a new test opens the page the address names. No test was weakened or skipped.

## Why

The person tapped a page on their phone and had to find it again in the full Studio. The desktop
already opens the page in Studio's window (`shell.rail-entry-window`).

## Covers

- shell.phone-shortcut
