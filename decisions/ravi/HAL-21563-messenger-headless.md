# Decision: the renderer-free exceptions lose Messenger's React entries

- Approval: the board's approved renderer plan on HAL-21548 (step 3b, task HAL-21563); Liam reviews the code and signs this note as the CTO
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:J346z10BJIN6Ru++KIuCORf0O1Jvyf4urc7/Xdu75WLmh/ZHbnXkePY7WdV/g8i85H47z6JJu7Q5MJNtLrM5Dw==

The `renderer-free` rule's exceptions list may only shrink. Messenger's six
feature `.ts` files that imported React now sit on plain stores, and the screens
reach them through thin `.tsx` hooks, so their `react` entries are removed from
`tooling/check/renderer-free-exceptions.json`. Entries are only deleted; the
rule itself doesn't change.

## Covers

- tooling/check/
