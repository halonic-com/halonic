# paperclip-client.item-kinds

- Status: active
- Since: unreleased
- Source: HAL-19491 (board approved Sofia's proposal: a badge says what kind of item it is, 26 Nov); task HAL-19665

The Paperclip provider shall give these inbox items a `kind` (requirement `ports.agent-messaging-item-kind`): `approval` for an approval, a `request_confirmation` card, a `request_item_verdicts` card, a secret proposal and a join request; `question` for an `ask_user_questions` card, a `request_checkbox_confirmation` card, a `suggest_tasks` card and a decision; and `elsewhere` for a `connection_intent` card. When an open card pins a stepper request the provider can read, its item shall have the kind `action` instead of the card's own kind. The provider shall give a card of any other kind no `kind`, so apps work it out from its fields, and shall still list it. A `connection_intent` card is answered only in Paperclip, so its item shall offer no options and shall have `answerElsewhere` with the link of its `webLink` (requirement `paperclip-client.web-link`). Without a `webLink`, such as on a connection that isn't `https`, there is nowhere to answer it, so the provider shall list no item for it. The kind of every item the provider lists shall agree with its fields (`inboxItemFits`).

## Examples

- Given an open approval, a pending confirmation card and a pending secret proposal,
  when the inbox is read,
  then each item has the kind `approval`.
- Given a pending checkbox card and an open decision,
  when the inbox is read,
  then each item has the kind `question`.
- Given a pending `connection_intent` card,
  when it is mapped,
  then its item has the kind `elsewhere`.
- Given a pending `connection_intent` card on task ACME-7 of a connection to `https://paperclip.acme.test`,
  when the inbox is read,
  then its item offers no options and its `answerElsewhere` link is `https://paperclip.acme.test/ACME/issues/ACME-7`.
- Given a pending `connection_intent` card on a connection to `http://localhost:3100`,
  when the inbox is read,
  then it has no item, and the other cards on its task are still listed.
- Given a confirmation card that pins a stepper request Halonic can read,
  when the inbox is read,
  then its item has the kind `action`, and it holds together.
