# workspace.tokens

- Status: active
- Since: unreleased
- Source: HAL-17826; board-approved scope on HAL-3191 (plan step 1); the secret-shape check of HAL-1844

The workspace shall read `tokens.yaml` as a list of tokens' metadata only: name, provider, purpose, scopes, where each is stored and used, owner, created, and optionally expires, next review and broad. When any text in the file has the shape of a secret, it shall refuse the whole file, naming only the place and the kind of secret, never its text. It shall refuse a field the file doesn't have and a date that isn't a real day. A token's due date shall be the earlier of its expiry and its review; without a next review, the review falls 90 days after creation, or 30 for a broad token. A due date within 30 days shall give a notice, and within 7 days, or past, a review.

## Examples

- Given a token whose purpose is a GitHub token's value,
  when `tokens.yaml` is read,
  then it is refused as a `github-token` at `tokens[0].purpose`, without the value.
- Given a token created 2026-09-01 with no next review,
  when it is checked on 2026-09-01,
  then it is due for review on 2026-11-30.
- Given a token due on 2026-12-31,
  when it is checked on 2026-12-24,
  then it needs a review.
