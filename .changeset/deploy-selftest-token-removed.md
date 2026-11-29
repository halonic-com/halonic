---
"@halonicjs/app-studio": patch
---

`halonic deploy` removes the Worker's self-test token once the new version passed its self-test and serves all traffic, so `/self-test` stays closed afterwards. If Cloudflare refuses the removal, the deploy says which secret to remove by hand.
