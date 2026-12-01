---
"@halonicjs/app-studio": patch
---

When a stepper stops a request before its change, such as when what Halonic read on the service differs from what the agent saw, the agent now gets only how each step ended, not what Halonic read or the service's own messages.
