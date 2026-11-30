# Decision: the phone's proposals line shows only while a proposal is open

- Approval: first-run gap G8 from the first-run flow check on HAL-22363 against the board-approved first-run-flow (HAL-7985); routed to the build in HAL-22375
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:E6nV8oYMKbPglb/1AReoXqwPmKVTlSy3de5DdNibANNjpPV8RVCiicIXOK3cKyHhX8EYIJ2wKYme4675K5+xBA==

The requirement inbox.proposal-items said a window that lists no proposals (a served Studio or a phone) always shows "Changes your runs propose show only in the desktop app, or with `halonic proposals` in a terminal on your computer." under Needs you. A new user has no proposals, so on a first visit the line is noise. It now shows only while the computer reports an open proposal, as the new requirement inbox.proposals-elsewhere-open says; its example names a computer that reports one. The test for the line gives the window a count of one; new tests cover a count of zero and no count.

Nothing reports that count yet: `InboxRuns.openProposalsElsewhere` has no implementation on the serve or remote side. So after this change the line is hidden in every served window and on every phone, including for people who do have open proposals, until HAL-22389 wires the count from the computer.

## Covers

- inbox.proposal-items
