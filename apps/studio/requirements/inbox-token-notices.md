# studio.inbox-token-notices

- Status: active
- Since: unreleased
- Source: HAL-21509 (scope of HAL-3191): the daily tokens check's findings as Inbox notices

While a workspace is open, the Studio's engine shall run the daily tokens check (`app.tokens-routine`) on the routine scheduler's tick, with the engine's clock and coordination, and keep its latest report on this device per workspace folder. The Inbox shall show one notice per token the latest report found due, the soonest first, counting the days from today, or one notice that `tokens.yaml` couldn't be read when the file was refused. Each notice can be dismissed as the other notices are (`studio.inbox-notices`). A failed check shall be reported and shall not hold the routines back. When storage can't be read or written, the report shall last until the window closes.

## Examples

- Given a workspace whose token "support-mailbox" is due for review on 2026-12-03,
  when the engine opens on 2026-11-29,
  then the Inbox shows "Token support-mailbox is due for review in 4 days".
- Given a token that expired on 2026-11-20,
  when the Inbox asks for the notices on 2026-11-29,
  then it shows "Token old-webhook expired 9 days ago".
- Given a `tokens.yaml` that doesn't parse,
  when the check runs,
  then the Inbox shows "tokens.yaml couldn't be read, so no token was checked".
