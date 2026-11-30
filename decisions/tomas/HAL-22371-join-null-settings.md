# Decision: a join's null defaults set no variables

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22371
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:zpJHyQ9S0HZjRbNZ27WjIP+lEEgfMoIsh+JT7923aAwQ55LihPlz5TWTATLf0Rbk232WUsvZPluxRBRpch12CA==

Since #7367, the Paperclip provider refused an agent join whose `agentDefaultsPayload` is `null`
as `envUnreadable`. Paperclip sends exactly that for a join accepted without defaults, so the
Inbox card showed "Couldn't record your decision" instead of the shell's "Approve this?" dialog,
and the click test's `card-join` step failed on `main`. A join's `null` now sets no variables,
like a missing field, as before #7367 and in v0.2.0. A string, a list or a number still fails
closed, and a hire's `null` `adapterConfig` still does.

The requirement `paperclip-client.risky-reach-unreadable` is updated to say this and gets an
example for a join's `null`. In the join test's list of refused values, `null` is replaced by `7`;
the new test checks the `null` case. No test was skipped or removed.

## Why

Found by the click test on `main` (HAL-22371). The review on #7381 asked for the requirement edit
and this note.

## Covers

- paperclip-client.risky-reach-unreadable
