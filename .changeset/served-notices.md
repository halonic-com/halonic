---
"@halonicjs/app-studio": patch
---

On a phone, the Inbox now shows Notices: routine runs that failed and runs your budget stopped, as the desktop app shows them. `halonic serve` gives the phone these through a new read-only list, `GET /api/notice-runs`.
