# Decision: the code folder offer step runs after the code folder step

- Approval: HAL-22574, PR 2 plan approved by Liam (the click-test step in the same PR); Liam signs this note in review
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:yYYhtVgWJLZc9iMdtNcotLTcZXiV+KzlhEkFovJ9HkJHgrOWGlXEbWvwDgxkqcOnFO9QTpO33mAOvypGtNioDg==

## What changes

`studio-click-test.code-folder-open-step` said the step runs last, since it leaves Studio's window
on Acme's code folder. It now runs after every other step but the new code folder offer step
(`studio-click-test.code-folder-offer-step`), which needs that folder open: on Home, Get set up
offers "Add an agent to this folder", and the chat it starts is open. The example "this step is
the last one" becomes "only the code folder offer step comes after this one", and the test that
checked the order now checks both places: `code-folder-open` second to last, `code-folder-offer`
last.

## Why

The task's "Done when" asks for a click-test step that opens an Acme-style code folder and sees the
offer on Home. Opening a code folder is what `code-folder-open` already does, so the new step
reuses the folder it leaves open, rather than open a second one.

## What does not change

What `code-folder-open` does and checks, and its failure codes. Every other step still runs before
it, on the demo workspace.

## Covers

- studio-click-test.code-folder-open-step
