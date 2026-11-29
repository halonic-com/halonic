---
"@halonicjs/app-studio": patch
---

On a Cloudflare deployment that sells through Halonic Cloud, a harness step's container time now counts against the plan. A step whose plan can't cover its container time stops with the plan's limit, and no container starts. A self-deployed Worker keeps running its containers with no limits.
