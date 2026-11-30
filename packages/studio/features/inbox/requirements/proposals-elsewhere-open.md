# inbox.proposals-elsewhere-open

- Status: active
- Since: unreleased
- Source: first-run gap G8 (HAL-22363, HAL-22375); flow-first-run 7.2 (HAL-663)

In a window that lists no proposals itself, such as a served Studio or a phone, the Inbox shall say "Changes your runs propose show only in the desktop app, or with `halonic proposals` in a terminal on your computer." under Needs you only when the computer reported at least one open run proposal at the last load. When the computer reports none, or reports no count, the line shall not show.

## Examples

- Given a phone whose computer reports 0 open proposals, then the Inbox shows no proposals line.
- Given a phone whose computer reports no count, then the Inbox shows no proposals line.
- Given a phone whose computer reports 2 open proposals, then the line shows under Needs you.
