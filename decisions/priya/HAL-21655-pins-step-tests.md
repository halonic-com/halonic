# Decision: step 13's "after each pin" leaves out the refused last pin

- Approval: Nora's review of halonic-com/halonic#7047 (HAL-21348) asked for it; HAL-21655
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:uEildSS5wQn1ozleJ1TnacL576ovLsymV3HLq4s+/OsYSzWm2yVguYUiZxrbuZPOhnGDhYGRohprQy66b84UAg==

The requirement studio-click-test.messenger-account-pins said "After each pin" the step fails when
"You can pin up to 3 chats." shows, which also read as covering the last pin, the one that must be
refused. The sentence now says it covers every pin the step expects to take a place, which is every
pin but the last. What the step does doesn't change.

## Covers

- studio-click-test.messenger-account-pins
