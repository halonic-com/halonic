# Decision: the kit's ContextMenu can open below an anchor

- Approval: Liam's review of halonic#7510 (HAL-22697, finding 4 of the 1 Dec look check HAL-22692)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:ncq3rdnlh1OI5lAmqo/oW5vkSDhDy8mGUBWnJLIhmNIJ/SEOQneam2/d1y9x4P7utSULdEmRIcXQDYV42QNrDw==
- Task: HAL-22697

## What changes

`kit.context-menu` gains an optional `anchor` on `ContextMenuTarget`. A menu opened without a point
(Shift F10, the Menu key) sits 4px below the anchor when the target has one, and below the element
otherwise, as before. The focus still goes back to the element on Escape, Tab or a pick. The
requirement gets one example for it; nothing in it is removed or weakened.

## Why

Under 900px wide the rail shows each entry's name under its button. The rail entry menu opened
from the keyboard sat right below the button and covered that name. With the entry's `li` as the
anchor, the menu sits under the name while the focus still returns to the button.

## Covers

- kit.context-menu
