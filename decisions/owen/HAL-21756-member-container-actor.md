# Decision: a run container's time counts against the member who started the run

- Approval: Paperclip task HAL-21756 (Liam's [minor] on HAL-18180); Nora reviews, Liam signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:ma5RTXkuokYWm3OlKZQBM+MZdjcK+EOMgk0t+32747SQZ0zBYiA3iPGaF9NWLOsVMnfUhFJ07YYKZOVmeejMAQ==

The container spend guard reserved a run's container time with the scope's own id as the actor,
since `run.started` records no starter. In an organisation scope that id isn't a member, so the
per-member caps never applied to container time. The run list already records who started each
run, from the signed-in principal, so the guard now reads it.

- The actor is the member the scope's run list names as the run's starter.
- A row that names nobody keeps the scope's own id: a user's scope is charged as before, and an
  organisation's reserve is refused, as its limits don't list that id.
- A member at their share is refused with `plan.member.cost`; another member's run still starts.

## Covers

- runtime.run-container-spend
