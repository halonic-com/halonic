---
"@halonicjs/app-studio": patch
---

The Inbox and Messenger no longer wait minutes on a Paperclip connection that went dead, for example after your laptop slept: a Paperclip read that hasn't answered within 30 seconds shows as offline, and the next refresh tries again.
