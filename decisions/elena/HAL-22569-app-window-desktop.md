# Decision: the desktop shell opens every rail entry in a window of its own

- Task: HAL-22569
- Approval: the plan on HAL-22566 (approved by Liam, 1 Dec 2026), from rail flows lines 37–42 (HAL-20673, document `rail-flows`); Liam signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:dSzH33x605HTkvJeft5rpnEVojlmg4rZrGJP12hOicfXh7JUJm+TL8zIC3zIYIKutZddPP3RBqwFB4RtluULBg==

## What changes

`studio.src-tauri.focused-apps` gains the rail entries' own windows: `--app home`, `code`, `library`, `runs` and `changes` open a window labelled with the entry's name, with Studio's icon and taskbar group (no shortcut, frame or AppUserModelID of its own). Its example "`--app runs` opens Studio" becomes "`--app settings` opens Studio", since `runs` now names a window. It also gains three commands: `open_app_window` (Studio's window only), `open_in_main_window` (the app windows only) and `take_window_request` (every window), with their refusals.

`studio.focused-app-window` changes "the shell opens no new windows" to "the shell opens new windows only for its own app windows, never for an outside page", and the window now opens the workspace Studio's window opened it on before falling back to the first in Recent.

No test was weakened or skipped. The `--app runs` test now checks `--app settings`; new tests cover each rail entry's name, the commands, their refusals and their capabilities, and the page taking the workspace.

## Why

The rail flows ask for "Open in new window" on every rail entry (line 37), one window per sub-app brought forward when asked again (line 39), and items of another sub-app sent back to Studio's window (line 41). The shell has to open those windows and hand them their workspace, so the two rules that said it opens none, or that `--app runs` opens Studio, no longer hold.

## Covers

- studio.src-tauri.focused-apps
- studio.focused-app-window
