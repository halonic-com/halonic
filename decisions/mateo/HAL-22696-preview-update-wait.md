# Decision: the preview's update check waits until Halonic.exe is unused before the silent update

- Approval: Liam (workflow) on PR 7507, for HAL-22696
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:b0/MKedyVvtHjTyG0dFYQ1mImPWm1XkBqn+QwZ4atBE0I7lPTdA9f5tlhg9vPnAz0bF3GeKZ58LuqJ/FpdOXBA==

## What changes

The Windows installer step in `.github/workflows/studio-preview.yml` installs the
older release and then the preview with `/S`. Before each silent install, when
`Halonic.exe` already exists, it now runs
`apps/studio/src-tauri/windows/wait-until-unused.ps1`. The script waits up to 60 s
until no process uses the file and logs the processes that held it. If the file is
still in use after 60 s, the step fails with that message instead of the
installer's bare exit code 2.

## Why

The preview run on `dab9e1ac2` (and on `4140abec6`, 30 Nov) failed when the update
installer exited 2 about one second after the older install finished. In a silent
install, Tauri's NSIS installer asks Restart Manager which processes use
`Halonic.exe`; if it can't close one, it stops with exit code 2 before copying
anything. On a fresh runner the likely holder is the virus scanner reading the
file the older install wrote a second earlier. Users aren't affected: their
`Halonic.exe` was written long before an update, and the in-app update already
waits for files to be free (HAL-11048).

## Security

- Only the preview's check step changes. `release.yml` and the signed installer
  are unchanged.
- No new permissions, secrets or actions. The script only reads which processes
  use a file.

## Covers

- .github/
