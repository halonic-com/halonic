# Decision: rule steps and the Node worker isolate state how they stop and fail

- Approval: HAL-19681, Liam's review of #7426 asks for this follow-up; Liam approves this note in review
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:X8tIOA5Wh6VbcdJDW1pOO97fyoW8VJ2ELpaXQA5MfkNv0J0rB0s2d56JBHpRvxDhWrBtPzkgErn8oZvjUhq4AQ==

## What changes

`engine.rule-state` gains one sentence: a cancel or the engine's close stops the rule in the
isolate, and a rule whose timer arrives once the engine is closing doesn't start. The first part
is what #7426 built and its two tests already verify under this ID; the second is the
`isClosed()` check this pull request adds to `RunRules.run`, with its own test.

`toolscript-quickjs-node.worker-isolate` gains one sentence: a result that can't be checked ends
the run with `toolscript.failed` and "The run's result couldn't be checked.", and the worker is
terminated. #7426 built that and tests it; the requirement didn't name the message.

## Why

Julian's security review and Liam's code review of #7426 both found the requirements silent on
behaviour the code and tests already hold. Nothing a run may do changes: a closing engine now
starts one worker fewer.

## Covers

- engine.rule-state
- toolscript-quickjs-node.worker-isolate
