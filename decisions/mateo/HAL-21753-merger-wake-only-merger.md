# Decision: the Merger wake starts only the Merger

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21753 (security follow-up to #6598, from the security sign-off on HAL-21747)
- Kind: internal
- Signature: ed25519:sha256:s6QbTuo7EHJ-9JxW-RnqP0pi0Jq_Jkrdog_YTzYt1lI:zLcmgKiSZYkHUQf6cCbZBaQccaFdSBtb0rPPHXSe/tCccXjP2Hx8d6v/AUvX5z5YEqbCDEfhXBOVj/V3DTrxDA==

## What changes

The Merger wake started a run of whoever held the task in `mergerWake.task`. It now starts one
only when that holder is the agent in the new setting `mergerWake.agent`. Held by anyone else, it
reads nothing, starts no run and logs one line per holder. The wake is on only when both the task
and the agent are set.

The requirement `paperclip.merger-wake` gains that rule and an example. No test was weakened or
skipped; a new test covers the rule, and a new pin in `host.test.ts` fails when a file other than
`plugin/merger-wake.ts` calls `agents.invoke(`.

## Why

`agents.invoke` can start any agent in the company with any prompt. If the Merger's task were
handed to someone else, they would get a no-task run with the pass prompt on each pull request
change, up to once every 45 seconds.

## Covers

- paperclip.merger-wake
