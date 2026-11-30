# Decision: the first-run bar gets its ways out on Model, a failed Run and Approve

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22374 (gap G1 of the first-run flow check on HAL-22363; the ways out are the board-approved first-run-flow section 5 on HAL-7985)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:cx8m9B8V4t7gLmJaO9DyRXArBqTHs0ruGeyINKWtNif3iGtft0zVJBXxQZonAHZha47k8Pmq9jSDevCqEXlaAg==

`first-run.bar` said the bar shows no way out on Model, Run and Approve "until the screens that own
them are built". Check this computer has shipped, so the bar now offers **Something wrong?** (which
opens it) and **Set up later** on Model, **Something wrong?** after a failed run and at Approve, as
first-run-flow 5 has it. While the run is going, the run's waiting line already offers **Something
wrong?** from 10 seconds, so the bar keeps only **Cancel run** there; after a cancelled or rejected
run it offers nothing, as the guide card's **Run again** is the way on. The requirement's example
of a failed run changes from "no way out shows" to **Something wrong?**. Its tests now expect the new
ways out; none was removed.

## Covers

- first-run.bar
