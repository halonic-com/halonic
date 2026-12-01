---
"@halonicjs/app-studio": patch
---

Right after Turn on history, before a first version, a chat turn now counts Local only saved on in workspace.yaml and sends no key to a provider. A Run or Run now refused because Local only changed since the background engine or `halonic serve` started now says so in a sentence, instead of an error id. Once Local only changes after the background engine or `halonic serve` started, a chat turn there no longer reaches any model until you restart it; for now it fails with the general "The model didn't answer" error.
