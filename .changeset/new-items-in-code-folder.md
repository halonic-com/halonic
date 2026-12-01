---
"@halonicjs/app-studio": patch
---

In a code folder, New agent, New workflow, New routine and the Library's New skill, New connector and New collection now save the new item in the folder's `.halonic/` folder, laid out as a workspace project's root, so your code stays as it was. The first agent or workflow also adds the Default hub there. Workspace projects keep their files where they were.
