---
"@halonicjs/app-studio": patch
---

New `halonic tokens list` and `halonic tokens check` read a workspace's `tokens.yaml`, a list of access tokens' metadata, and show which are due for a review: a notice 30 days ahead, a review 7 days ahead. A file that holds what looks like a token's value is refused.
