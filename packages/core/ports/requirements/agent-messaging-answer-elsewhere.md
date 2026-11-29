# ports.agent-messaging-answer-elsewhere

- Status: active
- Since: unreleased
- Source: HAL-18861 (board ask on HAL-10: no dead cards in Inbox and Messenger); proposal approved by Liam on HAL-18871

The `AgentMessaging` port shall let a source mark an inbox item it can't take an answer to with `answerElsewhere`, which says where it is answered: a `link` to that place, such as the task's page in Paperclip, a `site`, the source's name for that place, such as "Paperclip", or both. A source that has no `https:` page for the item, such as one reached over plain `http` on this computer, gives the `site` alone. Such an item shall take no answer, and every `AgentMessaging` shall refuse one with `bad-answer`. An item shall hold together only when its `answerElsewhere` has a `link` or a `site`, its `link`, when it has one, is an `https:` address, and its `site`, when it has one, is not blank and at most 80 characters long, checked as a `webLink`'s `site` is (`ports.agent-messaging-web-link`). An item with `answerElsewhere` shall hold together only without `questions`, `action` and `stepper`, since each of those is answered here.

## Examples

- Given an item with `answerElsewhere`,
  when it is given a reply, an option or an `answers` answer,
  then the answer doesn't fit.
- Given an item whose `answerElsewhere` link is `http:`, `javascript:` or a bare path,
  when it is checked,
  then it doesn't hold together, with or without a `site`.
- Given an item whose `answerElsewhere` has the site "Paperclip" and no link,
  when it is checked,
  then it holds together, and no answer fits it.
- Given an item whose `answerElsewhere` site is blank or 81 characters long, or that has neither a link nor a site,
  when it is checked,
  then it doesn't hold together.
- Given an item with `answerElsewhere` that also has `questions`, an `action` or a `stepper`,
  when it is checked,
  then it doesn't hold together.
