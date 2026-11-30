---
"@halonicjs/app-studio": patch
---

The background engine and `halonic serve` now notice history that was turned on while they run: the next Run, Run now and routine tick read the live version without a restart. While history is on but nothing is live yet, Run and Run now say "Nothing is live yet" instead of a server error.
