# Decision: React-free `./feature` entry points for the shell and the Overview feature

- Approval: a new entry in `extraExports` of `tooling/check/policy.json` needs the maintainer's review; Liam approved the plan on HAL-21553 and approves this note in his review of the headless app kit pull request
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:P+hRW8dss85zDmPoPy5g1IaYPlO2+n7WaLJi24+CPOoHLTY2b28ojcfDcBUjp5+RLCjSzNpGkvhlU1HScC/DAw==
- Task: HAL-21553

## What changes

`tooling/check/policy.json` gains two `extraExports` entries:

- `@halonicjs/studio-shell` may export `./feature` (`src/feature.ts`: `defineFeature` and the
  feature types). The file must stay React-free; a comment at its top says so.
- `@halonicjs/studio-feature-overview` may export `./feature` (`src/feature.ts`: `overviewFeature`).

## Why

Renderer prep 0c (HAL-21553, plan HAL-21548) needs a test that boots the Overview feature in
Node with no `react` or `react-dom` loaded. Both packages' main entry points load React: the
shell's re-exports its screens, and Overview's exports its views. The feature definitions
themselves are React-free, so a second entry point for each is the smallest change that lets a
headless test, and later a second renderer, load a feature without its screens. The other way,
moving `defineFeature` into `@halonicjs/app`, would change core; the maintainer chose the
entry points on the task.

`@halonicjs/testing-headless-app`'s test fails if `react` or `react-dom` loads, so the rule is
checked, not only written down.

## Covers

- tooling/check/policy.json
