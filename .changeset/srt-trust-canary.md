---
"@halonicjs/app-studio": patch
---

The sandbox check for srt now really tests the sandbox: it opens a short session and checks that files, ports, the internet and DNS stay blocked. Until now it always failed, so the sandbox choice could never show srt as ready.
