# Decision: a deploy refuses a commit whose workspace has an error, before anything is uploaded

- Approval: Liam routed HAL-21958 to Mateo with the design (stop on any error-severity issue in
  `deploy()`, before anything is created or written) and the OK to change `apps/cli`'s deploy
  message, after Julian's security review of #7215 (HAL-21373); Liam signs this note
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:nUqpInTIKWuRjtRJgvhYkOeH5XraQAX9+lTmiqkkIThNNiYhx7lREtVsHTV34i5ge2Zg+YGE6udqW6aLIUhLAQ==
- Task: HAL-21958

## What changes

- Requirement `cli.commands.deploy.run` adds one refusal to the gate before anything changes on the
  host: a commit whose workspace has an error, such as a file with a pasted key, fails with exit 2
  and "Nothing changed on Cloudflare.", with one line per error naming its file, line and code,
  never its message or a value from the file. One example is added for a key pasted into a
  provider's `options.apiKey`. Nothing else in the requirement changes.
- New requirement `deploy.workspace-errors` says the same for the Cloudflare target's `deploy()`,
  so every caller gets it, not only the CLI.

Why: the loader leaves a refused file out of what it parsed, but the snapshot uploaded every raw
file, so a pasted key reached the user's definitions bucket.

## Tests

No requirement was retired and no test was skipped or deleted. Test fixtures in the deploy package
that deployed a workspace the loader refuses (no `workspace.yaml`, or a routine naming a missing
workflow) now deploy a valid one, keeping what each test checks. New tests cover the refusal in
both packages, and show that the key isn't in the output and that no Cloudflare call is made.

## Covers

- cli.commands.deploy.run
- deploy.workspace-errors
- apps/cli/src/commands/deploy/requirements/run.md
- packages/targets/cloudflare/deploy/requirements/workspace-errors.md
