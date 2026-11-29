---
"@halonicjs/app-studio": minor
---

On a Cloudflare deployment with run containers, an agent that runs in Claude Code now runs in its run's own container instead of failing. The container's working folder starts empty apart from the agent's instruction files (its `AGENTS.md` and skills). Without run containers, such a run still fails with "harness unavailable".
