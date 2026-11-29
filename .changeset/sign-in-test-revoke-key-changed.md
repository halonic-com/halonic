---
"@halonicjs/app-studio": patch
---

A test Paperclip sign-in in a stepper now revokes only its own key. If another sign-in replaced the test key first, the stepper says so: Paperclip accepts the test key until it expires, and the other sign-in keeps working.
