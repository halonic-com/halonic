# Decision: an answer the shell couldn't read is a failed step, worded by Halonic

- Approval: /HAL/issues/HAL-21318 (Liam's OK on option 1, the same structured signal as HAL-20267, with his conditions)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:mefaXnoj24tXBbGe7WvMsEEYVWCWxj3sfRM0AEV7T3e3n23dv/a0HjOQ+V+BlGmA46G8H99ZQT9bsthRMkpWDQ==

`paperclip.set-secret` answered a lookup whose `200` body couldn't be read
with status 200, nothing kept and its own sentence, "Paperclip's answer
couldn't be read.", in `error`. Studio records every 2xx as
`action.step.succeeded`, so the step read "Done." and the sentence was
dropped. Since HAL-20267 the port also says `error` is never set on a
successful status.

The answer now carries a structured signal instead of text, the same way
as `more-than-one`:

- `ports.action-sender`: `ActionUnusable` gains `unreadable`, set only on a
  successful status whose body couldn't be read, with nothing kept and no
  error text. `error` stays the service's own message for a failed status
  and is never set on a successful one.
- `services.action-steps`: such an answer is recorded as
  `action.step.failed` with the new failure `unreadable` and the status,
  not as `action.step.succeeded`.
- `action-steppers.run`: the step's line names the service, in the shape
  #7418 gave the more-than-one line, "Failed: GitHub's answer couldn't be
  read.", without the status, and **Copy details** copies "Status 200.
  GitHub's answer couldn't be read." unquoted. Neither says the service
  refused the step or quotes the words as the service's.

The Tauri adapter takes `unreadable` only on a 2xx with nothing kept and no
error text, and rejects it on any other status as `malformed-answer`.
`ActionStepFailure` in `@halonicjs/events` gains `unreadable`, and the
shell's record check and the shared golden take it too.

Nothing has been written when this answer comes back. Set-secret's reads
(who the key is, the company and the catalog) run before its dialog and its
write. The one read after the dialog, the catalog read once more when a
create answered `409`, follows a create that wrote nothing, and no rotate
is sent after it.

## Covers

- ports.action-sender
- services.action-steps
- action-steppers.run
- packages/adapters/action-send-tauri/src/golden/record-events.json
