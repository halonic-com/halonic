# Decision: `--wsl-setup` takes the image's pinned SHA-256 and refuses an image that doesn't match

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-20583 (plan revision 3, design 4, approved by Liam, and by Julian for security; built on HAL-20593)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:3U/UijvqeKuXzGv4t+J9ls0gaPh2xbK6o+Rfke7eFwdaXE/UtWcDsonMfvLYl7Bf1qFmkM14sgiNj+lICFnnBA==

`agent-host.wsl-setup-command` gains a required flag, `--wsl-image-sha256`, which the shell fills with the
image's pinned SHA-256. Without it, or with a value that isn't 64 lowercase hex digits, the command refuses with
`bad-flags`. The setup hashes the image while it streams it into `wsl --import … -`. When the hash doesn't match,
it unregisters the distro before it ever starts and ends with `image-mismatch` (new requirement
`sandbox-srt.wsl-image-checked`). The requirement's sentence, its Source line and its examples say so. Nothing
it required before is dropped, and no test was weakened: every existing test still runs with the same checks,
the bad-flags rows now pass the hash so each still fails for its own flag, and there are new rows and a new
mismatch test.

## Covers

- agent-host.wsl-setup-command
