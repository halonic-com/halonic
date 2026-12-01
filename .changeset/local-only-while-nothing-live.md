---
"@halonicjs/app-studio": patch
---

Right after Turn on history, before a first version, a chat turn now counts Local only saved on in workspace.yaml and sends no key to a provider. A Run or Run now refused because Local only changed since the background engine or `halonic serve` started now says so in a sentence, instead of an error id. A chat turn in the background engine or `halonic serve` is now refused the same way once Local only is saved on after it started, so it no longer reaches a cloud provider until you restart.
