# Decision: step 13's "before each pin" and "after each pin" leave out the refused last pin

- Approval: Nora's review of halonic-com/halonic#7047 (HAL-21348) asked for it; HAL-21655
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:hV+55fNk8fbnLrpZpfnUBZ0tB9GeuY16rpZgu9obMgbyiSgrPdBzdUYe7UsQ0e0PQy0F9nXUFlKFQiijEUAaAg==

The requirement studio-click-test.messenger-account-pins said "Before each pin" the step waits for
exactly one row for the chat, and "After each pin" it fails when "You can pin up to 3 chats."
shows. Both read as covering the last pin, the one that must be refused, which the step opens
without that wait and expects the note for. The first sentence now says "Before each pin but the
last", and the second covers every pin the step expects to take a place, which is every pin but
the last. What the step does doesn't change.

## Covers

- studio-click-test.messenger-account-pins
