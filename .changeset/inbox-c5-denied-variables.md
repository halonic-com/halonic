---
"@halonicjs/app-studio": patch
---

The Inbox no longer approves a Paperclip secret binding, a hire or an agent join that would set a variable on the deny list, such as `NODE_OPTIONS`, `PATH` or `LD_PRELOAD`. It refuses one whose variables it can't read too. You can still reject them, or decide them in Paperclip itself.
