---
"@halonicjs/app-studio": patch
---

On Windows, Run now starts a routine in a workspace you trusted when one of its connectors' arguments holds characters Windows doesn't allow in a file name, such as a script passed to Perl. Before, the engine refused the workspace as untrusted. When the engine still finds a workspace untrusted, Run now opens the trust check instead of a toast with no way forward.
