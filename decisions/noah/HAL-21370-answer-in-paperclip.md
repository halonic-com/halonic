# Decision: a card Halonic can't answer links with "Answer in Paperclip", not "Open in Paperclip"

- Approval: HAL-21370 (item 10 of the board's acceptance list on HAL-19002: "Any kind Halonic can't answer shows 'Answer in Paperclip' instead of a card with nothing to answer with"); the reviewer of this pull request signs this note
- Kind: user-visible

## What changes

The requirements `inbox.agent-card-web-link` and `messenger.card-web-link` each gain one sentence and change two examples:

- For an item or card with `answerElsewhere`, its one page link says "Answer in _site_" instead of "Open in _site_". It still goes to the `answerElsewhere` page, and a card still never shows two page links.
- The example of an item with both links now names that link "Answer in Paperclip".
- The example of an item without a page now says it has neither an "Open in" nor an "Answer in" link.

An item Halonic can answer keeps "Open in _site_", unchanged.

No test was weakened, skipped or deleted. The two tests of these requirements found the page link by the words "Open in"; their helper now finds "Open in" and "Answer in" links alike, so the tests still fail on a second page link. Each test of an item with both links keeps its assertions and also checks the new words. The new requirements `inbox.answer-elsewhere` and `messenger.answer-elsewhere` have their own tests.

## Why

The board's acceptance list asks that a card Halonic can't answer says "Answer in Paperclip". Such a card had a reply field or answer buttons that could send nothing, and a link whose words, "Open in Paperclip", did not say that the answer is given there. The words are the board's own.

## Covers

- inbox.agent-card-web-link
- messenger.card-web-link
