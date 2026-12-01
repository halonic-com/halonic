# Decision: a check whose 2xx answer the shell can't read is unusable

- Approval: /HAL/issues/HAL-22484 (found in the security review of HAL-21318; Done when set on the task)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:m4Xn+4my6Sw2Trae2mFavnk2oynVnPL4YilXffJcDH8L+C/jypJnCPJxQmLUEyrl2gHnYVTaf79lstqjnX0OCQ==

A `GET` step's `2xx` answer whose body isn't JSON, such as a proxy's HTML
page with status `200`, came back from the shell as answered, nothing kept
and no `unusable`, so Studio recorded the check as `action.step.succeeded`.
That is the symptom HAL-21318 fixed for `paperclip.set-secret`.

`studio.src-tauri.crates.action-send.action-send` gains one rule and one
example: when a `GET` step's route keeps fields and the body isn't JSON (its
content type doesn't say `json`, or it doesn't parse), the shell keeps
nothing and marks the answer `unusable: "unreadable"` with no error text.
Studio already records that as `action.step.failed` (HAL-21318). A write
keeps today's behaviour: it has already happened, so it keeps nothing and
never reads as failed, which would invite a second run. A `GET` whose route
keeps nothing is unchanged, since there was nothing to read.

## Covers

- studio.src-tauri.crates.action-send.action-send
