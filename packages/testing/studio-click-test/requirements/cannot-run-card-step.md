# studio-click-test.cannot-run-card-step

- Status: active
- Since: unreleased
- Source: HAL-21313, from Nora's review of #7001 (HAL-21310): no click step opened an action-request card, so `inbox.agent-action-items` and `inbox.cannot-run-reach` had none

The click test shall, after the card kinds' steps and before Disconnect, needing Connect Paperclip, seed on the throwaway Paperclip, by the board on a task of its own, a confirmation card pinned to revision 1 of that task's `stepper-request` document: a request of two blocks, each a stepper this Halonic ships, which the Paperclip client reads but the Inbox opens only one whole stepper of, with 20 plain paragraphs of card text under its prompt, so the card's body has to scroll in the 800 × 600 window. It shall open the card from its row in the main window's Inbox, in the app's 800 × 600 window, going back to the list with Back to Inbox first when an answered card is open, and wait for "Halonic can't run this card's stepper:" with the reason a request of more than one stepper gets. When the card never shows them, the step shall fail as `NO_CANNOT_RUN`, with the screen's last words. It shall then fail as `CANNOT_RUN_PARTS`, naming each fault, when the reasons aren't in the card's body, are in its foot, the foot has no **Decline**, or the card holds another control besides **Decline** (such as Accept, Reject, or the written reply's box and **Send answer**); and as `DECLINE_OUT_OF_VIEW`, with the boxes it read, unless **Decline** lies wholly inside the card and the window. When Paperclip refuses the card, it shall fail as `NOT_SEEDED`. It leaves the card open.

## Examples

- Given an Inbox that shows the card with its reason in the body and **Decline** alone in a foot inside the card and the window,
  then the step passes.
- Given a card whose reasons sit in the foot, with **Decline**,
  then the step fails as `CANNOT_RUN_PARTS`, noting "the reasons in the foot".
- Given a card that also offers the written reply's **Send answer**,
  then the step fails as `CANNOT_RUN_PARTS`, noting "another control besides Decline".
- Given a card whose foot has no **Decline**,
  then the step fails as `CANNOT_RUN_PARTS`, noting "no Decline in the foot".
- Given a **Decline** whose box ends under the card's bottom edge,
  then the step fails as `DECLINE_OUT_OF_VIEW`, naming the boxes.
- Given an Inbox that opens the card as a plain approval, without the reasons,
  then the step fails as `NO_CANNOT_RUN`.
- Given a Paperclip that refuses the card,
  then the step fails as `NOT_SEEDED`.
