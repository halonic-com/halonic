---
"@halonicjs/app-studio": patch
---

An agent's or workspace's model settings that hold a pasted API key are now refused, like a models alias's. A provider's base address with a key as a password, or under `subscription-key`, `code` or after a `;` or `#`, is refused too.
