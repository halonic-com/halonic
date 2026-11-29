# List and check tokens with `halonic tokens`

A workspace can keep a list of the access tokens it uses in `tokens.yaml`, next
to `workspace.yaml`. The file holds metadata only: which token, who owns it,
where its value lives and when it is next due for a review. `halonic tokens`
reads it and tells you which tokens need attention.

## What `tokens.yaml` holds

Each entry under `tokens:` describes one token:

```yaml
tokens:
  - name: support-mailbox
    provider: Acme Mail
    purpose: Reads the support inbox for the triage workflow
    scopes: [mail.read]
    stored_in: [OS keychain]
    used_in: [support triage workflow]
    owner: Support team
    created: 2026-09-01
    next_review: 2026-12-01
```

- `created` is the day the token was made. `next_review` and `expires` are
  optional days, written `YYYY-MM-DD`.
- Without `next_review`, the review falls a set number of days after `created`
  (longer for a token marked `broad`).
- A token that expires before its review is due on its `expires` day.

Never write a token's value in this file. See [Fix a failing check](#fix-a-failing-check).

## List every token

```sh
halonic tokens list
```

This prints every token with its provider, why it is due and its due date,
soonest first. Add `--dir <folder>` to read a workspace in another folder, and
`--json` for machine-readable output.

## Check which tokens are due

```sh
halonic tokens check
```

This prints only the tokens due within 30 days:

| Mark | Means |
| --- | --- |
| ✓ | Due in more than 7 days. The line ends without a note. |
| needs you | Due within 30 days: "review soon". |
| ✕ | Due within 7 days, or past: "needs review". |

If nothing is due, it says "No token is due in the next 30 days."

The exit code is 1 when any token needs review, and 0 otherwise, so you can use
`check` in a script or a scheduled routine.

## Fix a failing check

**A token needs review (exit 1).** Review the token: check its scopes, rotate it
if you need to, then set a new `next_review` (or `expires`) in `tokens.yaml`
and run `halonic tokens check` again.

**"tokens.yaml holds what looks like a secret" (exit 2).** The command refuses
the file and names the line and the kind of secret, never its text. Remove the
value, keep it in the keychain or a secret store, and list only where it is
stored in `stored_in`. If the value was ever committed, rotate the token.

**"tokens.yaml can't be read" or a field message.** The file isn't valid YAML or
a field has the wrong shape. Fix the line the message names, then run the
command again.
