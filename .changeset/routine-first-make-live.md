---
"@halonicjs/app-studio": patch
---

Make live and run on a routine now starts its run in a workspace that has no version yet: the first version holds every changed item, not only the routine's file, so the run finds its workflow and agents.
