---
"@halonicjs/app-studio": patch
---

The Inbox no longer approves a Paperclip secret binding, a hire or an agent join that would set a variable it doesn't allow. A secret must be bound to a key's name, such as `ACME_API_KEY`, and a plain value may only set `TZ`, `LANG`, `LC_ALL`, `LOG_LEVEL`, `NO_COLOR`, `FORCE_COLOR` or `CI`. So it refuses `NODE_OPTIONS`, `PATH`, `LD_PRELOAD` or `ACME_REGION`, and a key written in as a plain value. It refuses one whose variables it can't read too. You can still reject them, or decide them in Paperclip itself.
