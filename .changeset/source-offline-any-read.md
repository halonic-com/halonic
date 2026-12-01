---
"@halonicjs/app-studio": patch
---

When Paperclip stops answering, every open window now shows it offline as soon as any read notices, and shows it back online the same way. Before, a window waiting for news heard of it only when the background sync noticed, so a quick ask could miss the lost line or the offline hint.
