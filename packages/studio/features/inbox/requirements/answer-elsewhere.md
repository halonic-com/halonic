# inbox.answer-elsewhere

- Status: active
- Since: unreleased
- Source: board acceptance list on HAL-19002, item 10 ("Any kind Halonic can't answer shows 'Answer in Paperclip' instead of a card with nothing to answer with"); task HAL-21370

When an agent's inbox item has `answerElsewhere`, so Halonic can't take an answer to it, such as Paperclip's card that asks to connect an app, its card in the Inbox shall show what it asks with no reply field and no answer buttons. Its one page link (`inbox.agent-card-web-link`) shall say "Answer in _site_" instead of "Open in _site_". When the item has no page to link to, neither an `answerElsewhere` link nor a `webLink`, the card shall say "Answer in _site_" as plain words, with the site its `answerElsewhere` names. While the item's source is offline or signed out, its card shall not say so ("Offline, as of …", "Sign in again to send your answer."), since nothing is sent from it; the list's own source line still says the state.

## Examples

- Given the open item "Acme Clicky asks to connect GitHub" with `answerElsewhere` and a `webLink` with the site "Paperclip",
  when its card shows,
  then it says "Acme Clicky asks to connect GitHub" and has one link, "Answer in Paperclip", no "Open in Paperclip" link, no reply field and no buttons.
- Given that item from a source that gives no page, with `answerElsewhere` naming the site "Paperclip",
  when its card shows,
  then it says "Answer in Paperclip" as plain words, with no link, no reply field and no buttons.
- Given a Paperclip task, a mention and a connection card that offers the option "Connect", each with `answerElsewhere`,
  when each card shows,
  then none has a reply field, a "Connect" button or "Send answer", and each has the one link "Answer in Paperclip".
- Given that item while its source is signed out, or offline,
  when its card shows,
  then it says neither "Sign in again to send your answer." nor "Offline, as of".
- Given an open item with the option "Connect" and no `answerElsewhere`,
  when its card shows,
  then it has its "Connect" button as before.
- Given an open item with no options and no `answerElsewhere`,
  when its card shows,
  then it has its reply field as before.
