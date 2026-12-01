# Decision: the quick-ask offline click step sends the box its focus event

- Task: HAL-21526
- Approval: Liam signs this note as the CTO; Nora named this way in her review of #7444
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:YcVwaAen/5ZavCAoYqsxjozd2Dildi2oMqFIY14+SDvYhu4Ul6SMUCm7/zLiulrGka9s6LxHkK9ofSrT0L7bAQ==

## What changes

- `studio-click-test.quick-ask-offline`: after switching to the `ask` window, the step sends the
  page the focus event it gets when its window comes to the front, waits up to 30 s for the agent
  chip, and fails as `NO_BOX` when the box's text box doesn't show. A `NO_BOX` example is added.
- `quick-ask-offline.test.ts`: the fake box draws its text box only after that focus event, shows
  the chip on the first read after it, and asks on Enter only once the chip shows, as the real
  box's `send()` does. A test covers `NO_BOX`.

## Why

The step failed on `main` in click-test runs 46559124638 and 46559943048 (`STEP_ERROR`, step 19):
the `ask` window was blank. Step 18 hides the box with Esc, and the box draws again only when its
page hears the focus event or the document becoming visible. `--app ask` can't give the window
the focus on the runner, and WebDriver can't put it in front, so the step now sends the event, as
`rail-front.ts` does for the rail.

## Tests

No test was skipped or weakened. Every existing example still holds; the fake now fails a step
that types before the focus event, waits for the chip before it, or doesn't wait for the chip.

## Covers

- packages/testing/studio-click-test/
- studio-click-test.quick-ask-offline
