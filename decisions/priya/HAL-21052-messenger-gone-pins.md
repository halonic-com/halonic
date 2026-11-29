# Decision: `messenger.pinned-chats` keeps 3 pins per shown account

- Approval: /HAL/issues/HAL-21052 (follow-up from the review of #6929); per-account pins chosen on /HAL/issues/HAL-21346
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:awsqs7lmF4qUb1HnFjND3dTtVg1YKQEHs/PLLdBmxZa58qGnUVzLatk7baNDEqkZljzVpMfopVtaxU+UrTXHAA==

Until now the Messenger kept one list of 3 pins on the device. A pin whose
source isn't listed any more, because its connection was removed from
Connections or because another linked account is shown, never counted as gone.
So it kept one of the 3 places, and nothing could unpin it: **Unpin chat**
exists only on an open chat.

The requirement now says that a pin whose source isn't shown is kept, but it
doesn't count toward the 3 and doesn't make room for a new pin. Each account
keeps its own 3 pins, and switching back to an account shows its pins again.
Pins of a removed connection stay on the device, out of sight. The device keeps
at most 30 pins across all sources; past that, it drops the oldest pin
whose source isn't shown, never a shown one. The rule on gone
chats (online, lists chats, but not this one) is unchanged.

The existing `verifies("messenger.pinned-chats", …)` tests stay as they were.
New tests check that three pins fit over a removed source's pin, and that one
account's pins survive three pins made in another, that a hidden pin shows
again with its source, and that the 30-pin cap drops only hidden pins.

## Covers

- messenger.pinned-chats
