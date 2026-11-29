# Decision: the click test's written-answer step also checks Submit's line "Write your answer to submit."

- Approval: HAL-21467 (a `[minor]` from the routine review of pull request 7071, left for after its merge as agreed on HAL-21462); the reviewer of this pull request signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:YHFYGIgjo7UIeN5YcHzZRimgVkCtQ6L+2in1PgtS30ROK3/9+A3wIEhotJax3RH0Ijvrm/06JMsE9ZIv2BXaCA==

## What changes

The `studio-click-test.written-answer-card-step` requirement gains one check and one example. After the step picks "Other" and the **Your answer** field shows, and before it writes anything, it waits for the line "Write your answer to submit." on the page. When the line never shows, the surface fails as `NO_WRITE_HINT`, a code no other branch of the step returns, and the step writes nothing there.

Everything the requirement asked before stays as it was. No test was weakened, skipped or deleted: the step's tests keep every assertion, their fake card now shows the line as the app does, and one test is added for a card that never shows it.

## Why

Pull request 7071 added that line to `kit.question-form-written`: while a picked "Other" has a blank field and every required question has a pick, Submit says what it still waits for. The click test's step names that requirement but did not read the line, so the installed app could lose it without the step failing.

## Covers

- studio-click-test.written-answer-card-step
