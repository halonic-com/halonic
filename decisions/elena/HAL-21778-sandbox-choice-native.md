# Decision: the messaging-only host answers the native sandbox choice, read only

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21778 (Liam's plan approval: PR 1 in three parts, the messaging-only host serves `GET /v1/sandbox/choice` read-only, and he signs this note)
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:rfHFdMo+zv2PMAK7lS4LN2Eaw+bvOrY1GTKk+wpureTaX0nA+mH1kJPNmprQJJCFCaPiiggllg+btBW2De0lBA==

## What changes

`agent-host.messaging-only`: a host started with `--messaging-only` and a profile folder now also
serves `GET /v1/sandbox/choice`. Its choice lists native `srt` alone, with srt's trust canary,
from the setting saved in the profile. It still answers 404 for every other path, including
`POST /v1/sandbox/choice/settings-changed`, so it never chooses again and never saves. "Make no
sandbox" becomes "open no session but the canary's": the host builds native srt only for the
choice's check and canary, with no sweep roots and no profile lock.

`studio.src-tauri.served-page`: the connect page may also call the new
`agent_host_sandbox_choice_native` command, added to the list. Like `agent_host_request`, it is
local only and in the same capability (`desktop-agent-host.json`).

No test is weakened, skipped or removed. The messaging-only test that every run, session and
bridge route answers 404 stays as it was. New tests check that the choice's GET is served, that
`settings-changed` answers 404, and that the choice lists only `srt`.

## Why

On Windows the harnesses' host runs in Halonic's WSL distro and its choice lists only `srt-wsl`.
When that host doesn't start, the page has no choice at all, so Settings › Agent sandbox can't
offer Sandbox for Windows (HAL-21478). The messaging host already runs natively beside the shell,
so it can answer for native `srt` without a third process. Reading the choice starts no agent:
the canary's session is srt's own probe, and the route can't change what runs.

## Covers

- agent-host.messaging-only
- studio.src-tauri.served-page
