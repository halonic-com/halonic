---
"@halonicjs/app-studio": patch
---

Changes: private files such as `.env` and `.envrc` no longer show up in the Changes list, and Create version never records them, even when a `.gitignore` doesn't list them.
