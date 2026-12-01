# Decision: click-test requirements name steps by title, not by number

- Approval: pending (Liam)
- Kind: internal
- Signature: pending
- Task: HAL-21668

Click-test requirements refer to a step by its title, so a new step in `clickTestSteps` can't make them stale.

## Covers

- `studio-click-test.connections-steps`
- `studio-click-test.conversation-look`
- `studio-click-test.files-tree-step`
- `studio-click-test.messenger-account-pins`
- `studio-click-test.paperclip-steps`
- `studio-click-test.places-open`
- `studio-click-test.steps`
- `studio-click-test.try-it-steps`

## What changes

- "step 32", "step 14" and similar become "the places step", "the chat-comes-back step" and so on.
- No behaviour, code or failure code changes.

## Why

Steps were inserted over time; 17 doc comments and several requirement lines named an older number.
