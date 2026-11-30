---
"@halonicjs/app-studio": patch
---

`halonic deploy` refuses a commit whose workspace has an error, such as a file with a pasted key, before anything changes on Cloudflare. It names each error's file, line and code, never the key, so a refused file no longer reaches the deployment's bucket.
