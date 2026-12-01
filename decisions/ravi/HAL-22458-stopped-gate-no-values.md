# Decision: a stopped gate's stepper result holds no kept value

- Task: HAL-22458
- Approval: HAL-22456, Liam chose option 2 on the task and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:0P7rhae26C+PlzkIGvOy3mdPFb9bRt59FJwSyUutD5yVP0yHKNk5G0kDVi7oVYMGBGbfvqNvYgD0AE89DvtxBg==

## What changes

- `paperclip-client.stepper-requests`: when a block of Studio's `action-result` failed with
  `state-changed`, a gate stopped the stepper, and the provider writes no kept field's value of
  any block, and nothing a service said, into the document `stepper-result` or the summary
  comment. Each block keeps its status ("done", "done by hand", "set on <date>", "not reached")
  and a failed block its cause, such as "failed (state-changed)". One example is added. When no
  gate stopped, nothing changes.

The answer names no changed field today (`ports.agent-messaging-actions` has no field for it), so
the result holds the cause only. Adding the changed field names to the answer is a core port change
with its own plan; Studio's side, which drops the kept values before they leave the machine, is
HAL-22462, for the action-steppers owner.

No rule is taken away, and no test was weakened, skipped or deleted. Two tests are added.

## Why

The shell holds the service token and the agent doesn't, so the shell is the trust boundary. A
stopped gate means the user never approved the step, so nothing the check read may leave the
shell. For example, `cloudflare.set-dns-record@1` keeps a proxied record's `content`: the origin
address Cloudflare's proxy hides.

## Covers

- paperclip-client.stepper-requests
