# Decision: the more-than-one line names the service and keeps the status for Copy details

- Approval: HAL-21767, the two [minor]s of the copy check of halonic-com/halonic#6865 (HAL-20267), with the copy check's own recommended wording; Liam approves this note in review
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:Iw9TX/ej4McDP7yA0qcMrUZxAnn4uVVgjal4HzVb12t+QcpFUN1IPiPJciGYGb7seYvhOIoQtn37IT65HC1UAw==
- Task: HAL-21767

`action-steppers.run` worded a check that found more than one match as
"Failed. The service found more than one match, and this step works on
exactly one. (status 200)". The copy check asked for two changes: name the
service like the other failure lines do, and keep the status out of the
line.

The line now reads "Failed: GitHub found more than one match, and this step
works on exactly one." (with the step's own service, such as Cloudflare).
**Copy details** copies the status and the same words, "Status 200. GitHub
found more than one match, and this step works on exactly one.", still
without "said:" and without quoting them as the service's.

The requirement sentence and its example change to match. Its test asserts
the new line, that the line has no status, and the new Copy details text.
Nothing else changes: the record, the failure `more-than-one` and when a
step gets it stay as HAL-20267 decided.

## Covers

- action-steppers.run
