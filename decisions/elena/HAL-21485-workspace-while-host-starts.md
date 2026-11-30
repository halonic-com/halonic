# Decision: Open demo and Open folder wait only for the window's engine, not the agent host

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-21469 (the board chose load time option D on 29 Nov: show the workspace while the agent host finishes starting; HAL-21485 carries it out, and Sofia checked the wording on HAL-21881)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:jnzDUnli6NcX9kw+iRRwdFKMT+h7pg0R5oFVkVsOYrdQ5FVtEWv4cSHMf1IanKDAi8iGQ0nqez8wW1Xci+xrBA==

`shell.welcome-start` held **Open demo** and **Open folder** until the whole start was ready, the agent host
included, while a Recent row waited only for the window's engine (HAL-19599). Now all three wait only for the
engine (the phase `engine_ready` or later): the workspace opens while the host still starts, and the status bar
says "Getting runs ready…" meanwhile (new requirement `shell.runs-ready-item`). The buttons are still off while
the engine waits from 2 seconds, and while the start has failed. The waiting line, its sentences, the failure
and "Halonic is ready" don't change.

The requirement's text and three of its examples now name the phase. In `welcome-start.test.tsx` the tests
about a held engine now answer the phase `page_loaded` (the fake's default is `engine_ready`), the held press is
released by `engine_ready` instead of `ready`, and two tests are new: the buttons stay on, and open a folder and
the demo, while only the host starts. No assertion was removed or loosened.

## Covers

- shell.welcome-start
