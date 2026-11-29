# Decision: a card Halonic can't answer links with "Answer in Paperclip", not "Open in Paperclip"

- Approval: HAL-21370 (item 10 of the board's acceptance list on HAL-19002: "Any kind Halonic can't answer shows 'Answer in Paperclip' instead of a card with nothing to answer with"); the reviewer of this pull request signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:f8JeIY72vzIVznQGGQMfN2tcVnEhowfzcX+P9ao8rvlrgOTjc2CzMEfnQy2LfMyuZ865GnRBBhzPHJXqslr9Cg==

## What changes

The requirements `inbox.agent-card-web-link` and `messenger.card-web-link` each gain one sentence and change two examples:

- For an item or card with `answerElsewhere`, its one page link says "Answer in _site_" instead of "Open in _site_". It still goes to the `answerElsewhere` page, and a card still never shows two page links.
- The example of an item with both links now names that link "Answer in Paperclip".
- The example of an item without a page now says it has neither an "Open in" nor an "Answer in" link.

An item Halonic can answer keeps "Open in _site_", unchanged.

The requirement `ports.agent-messaging-answer-elsewhere` changes what `answerElsewhere` may hold (plan approved by the maintainer on HAL-21507):

- It says where the item is answered with a `link`, a `site` (the source's name for the place, such as "Paperclip"), or both. Before, it was a link only.
- A link, when given, must still be an `https:` address; a `site` does not make another link hold together. The example with `http:`, `javascript:` and a bare path stays.
- A `site`, when given, is checked as a `webLink`'s `site` is: not blank and at most 80 characters. An `answerElsewhere` with neither does not hold together.
- An item with `answerElsewhere` holds together only without `questions`, `action` and `stepper` (review of #7100, settled on HAL-21370). Each of those is answered in Halonic, by a form, a stepper or Decline, so an item that had both would offer an answer the port refuses. No provider sends such an item today.

The requirement `paperclip-client.item-kinds` changes one sentence and one example, and gains an example:

- A `connection_intent` item's `answerElsewhere` now always names the site "Paperclip", and has its `webLink`'s link when it has one. Before, the item had `answerElsewhere` only when it had a `webLink`, with the link alone.
- The example with a page now says the `answerElsewhere` has the link and the site. A new example says that on a plain `http` connection it has the site and no link.

One test of `paperclip-client.item-kinds` changes what it expects, because the rule it checked changed: "gets no link when its task has no https page" expected no `answerElsewhere` at all, and now expects `answerElsewhere` with the site "Paperclip" and no link. The test of the item with a page keeps its link and also expects the site. The click test's position check in `basics-steps.test.ts` moves by one place (`slice(33, 36)`), since the new card step comes before the steps it names; it checks the same three steps. No other test was weakened, and none was skipped or deleted. The two tests of these requirements found the page link by the words "Open in"; their helper now finds "Open in" and "Answer in" links alike, so the tests still fail on a second page link. Each test of an item with both links keeps its assertions and also checks the new words. The new requirements `inbox.answer-elsewhere` and `messenger.answer-elsewhere` have their own tests.

## Why

The board's acceptance list asks that a card Halonic can't answer says "Answer in Paperclip". Such a card had a reply field or answer buttons that could send nothing, and a link whose words, "Open in Paperclip", did not say that the answer is given there. The words are the board's own.

A connection over plain `http` on this computer, as every local Paperclip and the click test's has, gets no `https:` page, so a source could not mark an item as answered elsewhere there, and the card kept its reply field. With a `site` alone, the source can mark it and the card says "Answer in Paperclip" as plain words. Links over `http` stay out, as before.

PR #7086 (HAL-19947) gave the connection card its `answerElsewhere` link while this change was open, only for a connection with an `https:` page. The two are joined here: the site always, the link when there is a page, so the card has no reply field on a plain `http` connection either.

## Covers

- inbox.agent-card-web-link
- messenger.card-web-link
- ports.agent-messaging-answer-elsewhere
- paperclip-client.item-kinds
