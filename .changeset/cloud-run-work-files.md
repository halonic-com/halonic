---
"@halonicjs/app-studio": patch
---

A cloud run of a Claude Code agent starts with the agent's working folder in `/work`: at most 2,000 text files, 10 MiB in all and 1 MiB each, never credential files or folders starting with `.`. A deploy lists the files it leaves out and stops when a folder is over the caps. Don't keep secrets in an agent's working folder: every user of the deployment can read them.
