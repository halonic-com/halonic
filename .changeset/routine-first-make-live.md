---
"@halonicjs/app-studio": patch
---

Make live and run on a routine now starts its run in a workspace that has no version yet: the first version holds the routine's file and every other changed item but private files such as `.env`, so the run finds its workflow and agents.
