# messenger.answer-elsewhere

- Status: active
- Since: unreleased
- Source: board acceptance list on HAL-19002, item 10 ("Any kind Halonic can't answer shows 'Answer in Paperclip' instead of a card with nothing to answer with"); task HAL-21370

When an open card in a chat has `answerElsewhere`, so Halonic can't take an answer to it, such as Paperclip's card that asks to connect an app, the Messenger shall show what it asks with no answer buttons, and shall not say that answering here answers it in the Inbox. Its one page link (`messenger.card-web-link`) shall say "Answer in _site_" instead of "Open in _site_". When the card has no page to link to, neither an `answerElsewhere` link nor a `webLink`, the Messenger shall say "Answer in _site_" as plain words, with the site its `answerElsewhere` names.

## Examples

- Given Chief's open card "Chief asks to connect GitHub" with `answerElsewhere` and a `webLink` with the site "Paperclip",
  when the chat is opened,
  then the card says "Chief asks to connect GitHub" and has one link, "Answer in Paperclip", no "Open in Paperclip" link and no buttons.
- Given that card from a source that gives no page, with `answerElsewhere` naming the site "Paperclip",
  when the chat is opened,
  then it says "Answer in Paperclip" as plain words, with no link and no buttons.
- Given that card,
  when the chat is opened,
  then it doesn't say "Answering here answers it there."
