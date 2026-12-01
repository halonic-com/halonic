---
"@halonicjs/app-studio": patch
---

An action request whose steps were all done but whose answer never reached the agent, because the window closed or the answer was refused, is now answered as succeeded when you open it again before it expires. Before, it waited with nothing left to run and only Decline ended it, as failed.
