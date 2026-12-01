---
"@halonicjs/app-studio": patch
---

A request whose last step is a check no longer ends as failed with "This changed since the request" when that check reads the change you just made, such as an environment's branch policy on GitHub. It ends as succeeded, and the agent gets what each step kept.
