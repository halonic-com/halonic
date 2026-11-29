---
"@halonicjs/app-studio": patch
---

New `halonic tokens list` and `halonic tokens check` read a workspace's `tokens.yaml`, a list of access tokens' metadata. `halonic tokens check` lists the tokens that expire or are due for review in the next 30 days, and fails when one is 7 days away or less. A file that holds what looks like a token's value is refused.
