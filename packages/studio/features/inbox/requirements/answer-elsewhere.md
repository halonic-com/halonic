# inbox.answer-elsewhere

- Status: active
- Since: unreleased
- Source: HAL-21533, from HAL-21532 (Liam's call): Studio follows the port contract of `InboxItem.answerElsewhere` (`ports.agent-messaging-answer-elsewhere`)

When an agent's inbox item has `answerElsewhere`, its card in the Inbox shall show no option buttons and no reply field, whatever the item's kind, and shall keep its "Open in _site_" link (`inbox.agent-card-web-link`). An item without `answerElsewhere` shall keep its options or its reply field.

## Examples

- Given an open Paperclip task, mention or connection card with `answerElsewhere` and a `webLink` to the site "Paperclip",
  when its card shows,
  then it has no "Your answer" field and no option buttons, and it has one "Open in Paperclip" link to the `answerElsewhere` page.
- Given an open item without `answerElsewhere` and without options,
  when its card shows,
  then it has the "Your answer" field.
