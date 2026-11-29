# Decision: a browser gives its own reason for a Paperclip request, and a sign-in definition signs in only

- Task: HAL-20429
- Approval: follow-up findings from the maintainer's and the security reviewer's reviews of #6768, recorded on HAL-20429 (https://paperclip.halonic.com/HAL/issues/HAL-20429). The provider key wording is Sofia's, as designer, from her check of #6728 on HAL-20436. Team decisions with no board card (HAL-2282 rule).
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:nzRHTY1nDNVdDz/oxwcAlpIdoFl9rv2lmdvV7/m16STp/OxSm66rUY5syBoGsA+IxiMA9sjd+gx/gojHsziEAg==

## What changes

In a browser, Studio has no connections, so a Paperclip request with a `host` used to be refused
with "`<host>` isn't a Paperclip you connected in Settings › Connections". That is wrong when the
user connected that Paperclip in the desktop app. The browser now gives "Paperclip requests run
only in the Halonic desktop app". It still draws no steps and offers only **Decline**, so no
request runs that didn't run before.

A definition with `sign-in` steps runs on a connection with no key, since those steps make the key.
A new test fails when a shipped Paperclip definition with `sign-in` steps has a step of another kind,
so that exemption can never open a page on a host this computer isn't signed in to.

The last line of the four provider key steps (Anthropic, OpenRouter, Cloudflare, Google) said to
paste the key "where the next step of this stepper tells you", but each of those steppers has only
one step. It now says to paste it only into Paperclip Secrets when you store it there. Their
summaries say "copy it to store in Paperclip Secrets" instead of "for the next step". The guide
tests compare the line through the shared constant; the catalog hashes are regenerated.

The requirement `action-steppers.paperclip-host` now says what a browser shows and that a sign-in
definition holds only `sign-in` steps. The hook's browser test expects `desktop-only` instead of
an empty list; it checks the same case more strictly. No test was weakened or skipped.

## Covers

- action-steppers.paperclip-host
