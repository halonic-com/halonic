# Decision: a call step may send a value an earlier step kept, only from the shell's own answers

- Task: HAL-21193
- Approval: the maintainer's plan approval on HAL-21193 (30 Nov), with points 1 to 5; Liam reviews the pull request and signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:3OjSptEvV05g66Xl6akvjLntem47n63mYq3xM40iV4XZ5jPrw08nQmLoVC3mSRjJU6odhgPQDtIujBa/gvvMDg==

## What changes

This is the first of three pull requests (core and port, then the shell and Studio, then `github.create-repository@2`). A stepper definition's `call` step may name `kept` values: a path or target name filled from a field an earlier `check` or `call` step kept, such as the new repository's `id`. `routesOf` writes them on the route as `keptPlaceholders`, out of the page's `placeholders`, with the source check's fixed (`equals`) and kept-field (`equalsKept`) rules. A check may compare a kept field with another step's kept field (`equalsKept`), and may pick one item of a list answer (`pick`), stopping with its own reason when the first page has no such item. The port gets the types for both, a `run` on `ActionSendRequest` and the refusals `unknown-run`, `kept-missing` and `kept-mismatch`. Nothing in the catalog uses them yet, so the generated route list doesn't change. The `ports.action-sender` type test now lists `run` among the request's keys and checks that a run holds only `approval` and `id`. No test was weakened or skipped.

## The rule

1. The agents' GitHub App is pinned by its numeric `app_id`, never its slug: a rename can change the slug, the id never changes. The catalog constant and the route list's `equals` both use `app_id`; `app_slug` appears only in the target, for people to read.
2. An installation is tied to the new repository's account by id: the check requires its `account.id` to equal the `owner.id` the create call kept (`equalsKept`), never the `{owner}` text, whose case can differ.
3. The shell makes the run's id on the run's first step and ties it to the approval and `definition@version`. It refuses an id it didn't make, or one tied to another approval or definition. It keeps a run's answers in memory only, for 15 minutes at most, and clears them when the request ends. A kept value comes only from those answers, never from the page.

## Why

Julian's security review of #6974 found that `installation_id` is a request value, so a `PUT /user/installations/{installation_id}/repositories/{repository_id}` built from request values would give the new repository to whichever installation the requester names. Taking the ids from the shell's own answers, after a check tied the installation to the agents' app and the new repository's account, closes that.

## Covers

- ports.action-sender
