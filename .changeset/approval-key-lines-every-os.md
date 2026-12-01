---
"@halonicjs/app-studio": patch
---

When Studio can't confirm an approve because it can't read its approval key, the Inbox card now names where your computer keeps the key: the Keychain on macOS, Windows Credential Manager on Windows, or your keyring on Linux, with the step for that system. When Halonic is set up with another computer's key, the card is shorter and offers **Show folder**, which shows the key file to delete. Create version now says "these files are private and never go in a version" when only private files are left.
