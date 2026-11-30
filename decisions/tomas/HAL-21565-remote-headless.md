# Decision: the renderer-free exceptions lose Remote's entries

- Approval: the board's approved renderer plan on HAL-21548 (step 3d, task HAL-21565); Liam reviews the code and signs this note as the CTO
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:EqbmdTiN1Wn5fWtFTMirCP78vbBCMXsacIHG3wjbbe/+tE55vQrCFyoFNGkyOsJ/l/iQoBJvLAx9fn9j4MEhAA==

The `renderer-free` rule's exceptions list may only shrink. Remote's seven
feature `.ts` files no longer import React: their logic is plain stores and
functions, and the hooks the screens use moved into `.tsx` files next to them.
So Remote's seven `react` entries are removed from
`tooling/check/renderer-free-exceptions.json`. Entries are only deleted; the
rule itself doesn't change.

## Covers

- tooling/check/
