---
"@halonicjs/app-studio": patch
---

Two new release action steppers. The first merges a release pull request directly, at the head commit the request names. It stops if the pull request is closed, comes from a fork, or its head changed since the request; GitHub also refuses the merge if the head moves after that check. On a branch that requires a merge queue, GitHub refuses the merge unless you may bypass its rules, and a bypass skips the queue's checks. The second stepper approves a staged npm version on npmjs.com, with exact steps to check its commit and ref first.
