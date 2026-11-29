# Decision: the renderer-free exceptions lose their localStorage entries

- Approval: the board's approved renderer plan on HAL-21548 (step 2a, task HAL-21555); Liam reviews the code and signs this note as the CTO
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:effNhY4Kp8rnbaIi10cxsrrLPAqNtW4K1Z+bWUPMEm+XvL4YMJbhIsrGkO7PVQ17rYXRFQ7egLJoJDzlSIQACg==

The `renderer-free` rule's exceptions list may only shrink. The account menu,
Inbox, Messenger, Overview, Quick Ask and Settings now keep their device values
through the `PreferenceStore` service instead of reading `localStorage`, so
their `local-storage` entries are removed from
`tooling/check/renderer-free-exceptions.json`. Entries are only deleted; the
rule itself doesn't change.

## Covers

- tooling/check/
