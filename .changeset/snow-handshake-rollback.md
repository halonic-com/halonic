---
"@halonicjs/app-studio": patch
---

The encrypted connection to your phone and to the agent host now uses snow 0.10.2, which fixes RUSTSEC-2026-0626: a tampered handshake message could stop the connection from being set up.
