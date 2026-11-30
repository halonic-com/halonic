# Decision: React-free entry points so the Inbox boots headless

- Approval: new `extraExports` entries and a change to the `packages` and `layers` rules in `tooling/check` need the maintainer's review; Liam approves the plan on HAL-21562 and this note in his review of the pull request
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:GUslJJlkTJlfAT4Oo3zdgawT6M7kWcx1/lmAFjEGG+OwSrFaGlkIKr/AvkyZ+4uJ+pCqHBwYQSaqIHTTDdUACw==
- Task: HAL-21562

## What changes

- A feature may export `./service-keys` besides `.` and `./api` (`packages` rule), and a feature may import
  another feature's `./service-keys` besides its `./api` (`layers` rule). The file holds only the feature's
  service keys and must stay React-free; a comment at its top says so. Action steppers, Runs and Settings get
  one in the next pull request of this stack, because the Inbox's `feature.ts` lists their services in `wants`.
- `tooling/check/policy.json` gains two `extraExports` entries: `@halonicjs/studio-shell` may export
  `./announcer` (`src/announcer/announcer.ts`) and `@halonicjs/studio-kit` may export `./waiting-time`
  (`src/text/waiting-time.ts`). Both files are React-free; the Inbox's logic reads `announceQuietMs`,
  `clockTime` and `endedAgo` from them.

The rules land in their own pull request because CI runs the policy rules from the base commit's copy: a rule
change takes effect only after it merges.

## Why

Renderer prep 3a (HAL-21562, plan HAL-21548) needs a test that boots the Inbox in Node with no `react` or
`react-dom` loaded. The Inbox's `feature.ts` reached React through the `./api` entries of three other features
(each also exports its screens) and through the main entry points of the shell and the kit. Splitting the keys
into their own React-free entry is the smallest change; making every `./api` React-free would move the shared
components of three features and their callers in the same pull request.

The Inbox's headless test fails if `react` or `react-dom` loads, so the rule is checked, not only written down.

## Covers

- tooling/check/
- tooling/check/policy.json
