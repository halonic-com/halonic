---
"@halonicjs/app-studio": patch
---

On Windows, pressing Trust in a workspace's trust check now saves the trust, so the workspace's programs, such as a stdio connector, can start. Before, the trust store refused the folder's path and nothing started.
