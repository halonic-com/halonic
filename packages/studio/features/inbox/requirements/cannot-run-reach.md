# inbox.cannot-run-reach

- Status: active
- Since: unreleased
- Source: task HAL-21310, from the look check of #6991 on HAL-21305 (17 reasons pushed **Decline** under the card's and the window's bottom edge); builds on `inbox.agent-action-items` and `inbox.card-bar-reach`

When an agent's card holds an action request Halonic can't run, in a window taller than 576px, the Inbox shall put the "Halonic can't run this card's stepper:" reasons in the card's one scroll area, its body, after the agent's text and followed by the card's "Open in _site_" link when it has one, and keep **Decline** in a foot under it that never scrolls and holds only the card's reason or failure line and **Decline**, so **Decline** stays in view however many reasons there are. In a short window (at most 576px tall) the item pane scrolls the whole card, as `inbox.card-surface` says.

## Examples

- Given an 800 by 600px window and an open agent's card with 17 reasons Halonic can't run its stepper,
  when the card shows,
  then **Decline** lies wholly inside the card and the window, and the reasons are in the card's body, its one scroll area.
- Given such a card with a page in Paperclip,
  when the card shows,
  then "Open in Paperclip" is in the card's body, after the reasons, and the foot holds only **Decline**.
- Given a short window,
  when such a card shows,
  then nothing in the card scrolls on its own and the item pane scrolls the whole card.
