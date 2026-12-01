# Decision: a stopped gate's answer holds no kept value

- Task: HAL-22462
- Approval: HAL-22456, the maintainer chose option 2 on the task and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:x8TXXwIc8Nfb4kZpDW5U4sr1l2KWQszUjWCV6855qkqSRysU4ot42++R+nt9Gy4+DrhOFlzDbr2BN1E2BZcaDA==

## What changes

- `action-steppers.expect-stop`: when the `action-result` answer lists a step as failed with
  `state-changed`, a gate stopped the request, and Studio sends no kept field's value (`kept`)
  and none of a service's own words (`error`), of any step. Each step keeps its number, outcome,
  status and failure, and `byHand`, which Studio sets itself and no service sent. One clause and
  one example are added. When no gate stopped, the answer is as before.
- `src/run/expect-stop.test.ts`: the answer its first test expects no longer lists step 1's
  `kept: { required_approving_review_count: 1 }`. That is the old behaviour this decision ends;
  the test makes as many `expect` calls as before.

The rule holds for every gate that lists `state-changed`: a changed `expect`, a broken `requires`
rule, a missing `requiredExpect` field and a `changedAfterStart` check that didn't pass. A secret
step's "set on <day>" is a kept field too, so it is left out; the Paperclip provider writes that
line from the catalog, not from the answer.

The answer names no changed field: `ActionResultStep` (`ports.agent-messaging-actions`) has no
field for it, and adding one is a core port change with its own plan. The provider's side, which
drops the same values from `stepper-result`, is HAL-22458.

No rule is taken away and no test is skipped or deleted. Five tests are added.

## Why

The shell holds the service token and the agent doesn't, so the shell is the trust boundary. A
stopped gate means the user never approved the step, so nothing the check read may leave the
computer. For example, `cloudflare.set-dns-record@1` keeps a proxied record's `content`: the
origin address Cloudflare's proxy hides.

## Covers

- action-steppers.expect-stop
- packages/studio/features/action-steppers/src/run/expect-stop.test.ts
