# Decision: connection_intent items link to Paperclip; item-kinds wording made exact

- Approval: HAL-19947 (review follow-up from Nora on #6623, HAL-19665); Liam approves this note in review
- Kind: user-visible

Review follow-up from #6623 (HAL-19665, HAL-19947). A `connection_intent` card got the `elsewhere`
badge but no `answerElsewhere`, so the Inbox would show a reply field the provider refuses. The
requirement now says such an item offers no options and links to its task's page in Paperclip.
The reviewer's two wording fixes make it exact: only the listed items get a `kind`, and only an
open card that pins a stepper becomes an `action`. No test is weakened: the unknown-kind test now
also checks that the item is still listed.

## Covers

- paperclip-client.item-kinds
