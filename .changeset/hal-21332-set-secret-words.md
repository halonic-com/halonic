---
"@halonicjs/app-studio": patch
---

Saving a secret in Paperclip reads in plain words: "Show the request" says Studio saves the secret in Paperclip instead of showing the step's internal name, a failed save without a reason says to try again instead of giving a status code, and the Paperclip sign-in says "team" instead of "company".
