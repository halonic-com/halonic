# Decision: the feedback overlay's box shows the still taken at the press

- Approval: Sofia's UX acceptance row B8 on HAL-20245 (decided there, relayed on HAL-19893), answering the open-menu question from the review of #6567
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:NU8bzD1MAt8tk94eTqdXKV3fOoybv2AkY2fCr0RdBZJO1iznDT8wfewyrF+0Wbb8scaquZyICS5pn7ndZvqOBw==

Opening the selection overlay with `showModal()` closes any kit `Menu` or `ContextMenu` the app
has open (`popover="auto"`), as every modal does. The crop still showed the menu, since the shell
takes the still at the press, but the box drawn over the live window didn't, so what the person
saw while dragging wasn't what was sent.

`feedback.overlay` now says that while a box is being drawn, it shows the still the shell took at
the press, from the new `plugin:feedback|still`, so the box shows what its crop will hold, an open
menu included. It also says that the live menu closes when the overlay opens, and that the box
shows the live app when the shell gives no still. The dim outside the box stays see-through over
the live app.

`studio.src-tauri.feedback-capture` gains `plugin:feedback|still`: the window whose press took the
still gets it whole, for its overlay, and the still stays held for the selection. Another window
is refused as `other_window`, a window that isn't Studio's as `not_a_studio_window`, and a dropped
still as `gone`. This gives the page nothing new: it could already select the whole still and read
its crop. The `desktop-feedback-capture` capability grants `feedback:allow-still` to the same three
windows, and its test lists it.

Two tests in `in-app-feedback.test.tsx` checked that one start made exactly one shell call. The
overlay now also asks for the still, so they count only the `start` calls, which is what they
check: one feedback starts. The shared fake shell answers `still` with a still of the size
`start` names.

## Covers

- feedback.overlay
- studio.src-tauri.feedback-capture
