---
"@halonicjs/app-studio": patch
---

Halonic starts its agent host as soon as the app opens, instead of waiting for the window to load. On Windows the sandbox starts while the window is still loading, so runs are ready sooner.
