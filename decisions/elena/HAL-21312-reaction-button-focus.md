# Decision: the phone's "Add a reaction" shows only while the button itself has focus

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21312 (the look decision on HAL-21301, follow-up to #6997). Liam approves the change in review on HAL-21312.
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:sB04qR0ifm/d6LU+kfbSq0jYYEBlVq679Br4V2hNSp5M3DiDG2jLxHeCWly6LT0c3PK7BsGOGwTCb2K637XoBw==

## What changes

`remote.phone-reactions` (draft): each message's "Add a reaction" button is "in the tab order and shown while the button itself has focus", no longer "shown while focus is inside that message". This is the desktop's trigger. Tab, a switch and a screen reader still reach the button, and the sheet still gives focus back to it.

Tests changed to follow, in `phone-reactions.test.tsx`: three tests expected the old class names (`group-focus-within/reactable:not-sr-only` and `group-focus-within/reactable:mt-1.5`) and now expect `focus-within:not-sr-only` and `focus-within:mt-1.5`. Their other checks stay as they were: the tab order, `size-8`, focus back on the button after the sheet closes. The keyboard test no longer checks for `group/reactable` on the message, because that class is gone. A new regression test checks the new classes on a message with chips and on one without, and that no `group-focus-within/reactable:` class is left. No test was skipped or weakened.

## Why

On Android's Chromium a tapped chip or link takes focus, which showed the button: on a full row of chips it wrapped and moved the chat 38 px, sometimes moving the chip under the finger too, and on a message with a link but no chips it opened the line under the message. A finger uses the long-press, so the button is for the keyboard and the switch only. iOS Safari never focuses a tapped chip, so Android now behaves like iOS.

## Covers

- remote.phone-reactions
- packages/studio/features/remote/src/phone/phone-reactions.test.tsx
