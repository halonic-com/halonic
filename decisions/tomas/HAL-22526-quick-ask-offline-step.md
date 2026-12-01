# Decision: the quick-ask offline click step waits for the offline hint

- Task: HAL-22526
- Approval: Liam signs this note as the CTO
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:/+GJQCEcZdKuM2PULyXT0K0UaxynHv4TJx3nTG9a/dYfQRrnxoDlrLubJNd4hVcJD8Aij2paxAm5Gav8NthYCA==

## What changes

- `studio-click-test.quick-ask-offline`: once the lost-connection line shows, the step waits up to
  30 s for the hint row to say "{source} is offline" with its amber dot, instead of reading it
  once, and its `NO_OFFLINE_HINT` note ends with the box's last words. Two examples cover a hint
  that shows 20 s after the lost line (the step passes) and 40 s after it (`NO_OFFLINE_HINT`).
- `quick-ask-offline.test.ts`: the fake box can draw the hint a set time after the lost line,
  counted from the step's sleeps, and a test checks that `NO_OFFLINE_HINT` names the hint and
  carries the box's last words.

## Why

Click-test run 46582157163 on `main` (`42f692895`) failed step 19 as `NO_OFFLINE_HINT`: the lost
line, which names "Paperclip · 127.0.0.1 · Board", was found in the `ask` window, and the hint was
read once, right after it. The box draws the two from separate reads: the lost line from the
answer's read, the hint from reading the agents again on the same change. Either can land first,
so the hint may come a read later. The step's screenshot shows Studio's main window only because
the runner takes it after the step has gone back there, so it says nothing about the box.

If the hint still doesn't come in 30 s, the note's last words show what the box drew, so the next
run tells a product fault from the test's.

## Tests

No test was skipped or weakened. Every existing example still holds; the hint must still show,
with its amber dot, for the source the lost line names. `ask-box-offline.test.tsx` in quick ask
now also checks the hint while the lost line shows.

## Covers

- packages/testing/studio-click-test/
- studio-click-test.quick-ask-offline
