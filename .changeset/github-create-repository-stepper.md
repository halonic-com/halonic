---
"@halonicjs/app-studio": patch
---

A new action stepper creates a GitHub repository. It starts private, with squash merging only, auto-merge on, branches deleted after a merge and the label `built-on:paperclip`. Then it adds an environment with its protection, the ruleset, one Actions secret and the agents' access, and makes the repository public if the request asks. At the end it reads the settings back and shows them next to the settings it set. You type the repository's full name before each change is sent. A second small stepper adds the repository to a Paperclip project.
