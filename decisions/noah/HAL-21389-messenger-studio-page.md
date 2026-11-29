# Decision: on a phone the rail keeps the entry of the page the phone shows

- Approval: /HAL/issues/HAL-21389 (the task's last point, the review's [minor] on #7036; the plan is approved on the task)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:7Xdo8Tr6f+1RiQXPh/W3Iow8I6yXzt3q2JCphYD7WJOFF2gP6OK1myOInFMxRrAeIjBju3ypuF2lgbC7OnacAQ==

`shell.rail-entries` said the shell keeps the entry of the sub-app the active tab shows while its
rule no longer holds, so an entry never disappears under the person. A phone keeps its own places:
the active tab stays on Home while the phone shows Messenger, so the phone's Messenger tab could
leave the bottom navigation while the person was in Messenger.

The clause now names the page the person is on: the active tab's on the desktop, and the phone's
page while the window shows the phone layout. One example is added for the phone. The desktop is
unchanged, and a test at 1280px holds that the active tab's entry is still the one kept there.

Nothing is weakened: the promise is the same, an entry never disappears under the person, and it
now holds on a phone too. No shipped entry is affected yet: the phone's Messenger tab shows only
once Messenger's entry opens its page (HAL-21060).

## Covers

- shell.rail-entries
