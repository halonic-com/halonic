---
"@halonicjs/app-studio": patch
---

A test Paperclip sign-in in a stepper now revokes only its own key. If another sign-in replaced the test key first, the stepper says so, and the test key stops working when it expires.
