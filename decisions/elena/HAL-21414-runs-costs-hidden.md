# Decision: the Runs app's list shows no Costs › button while Studio has no Costs view

- Task: HAL-21414
- Approval: Nora reviews the pull request; Liam signs this note after her approval
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:hEjaQwlPRf4n/2S+XsNnaR0VadwC/pGbuZ5Uv6reyW/p7RNnyT0dSlDXgNn1iSbDsR8pTbkior2JDby57POnDg==

## What changes

- `runs.app-list` keeps the **Costs ›** button that opens the Costs view, but the list shows no button while Studio has no Costs view. A new example says so.
- `RunsAppList`'s `onCosts` becomes optional, and the button renders only when it is given. The Runs app passes none until the Costs view exists.

## Why

The flow check on HAL-21406 (item 2) found that **Costs ›** did nothing: the Runs app passed a handler that ignored the click, waiting for a Costs view that HAL-18725 didn't bring. A button that does nothing is worse than none. The Costs view is a later task, which gives the button back by passing `onCosts`.

## Tests

No test was skipped, weakened or deleted. New: "shows no Costs button when there is no Costs view to open" in `runs-app-list.test.tsx`, which fails on `main`'s code. The existing test still clicks **Costs ›** when `onCosts` is given.

## Covers

- runs.app-list
