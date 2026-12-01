# Decision: the workspace's connections folder is not a code folder

- Task: HAL-22460
- Approval: HAL-22460, the maintainer's call there to fix forward what makes the click test's window-to-front step fail on main; the reviewer of the pull request signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:9UisFspFo+MONp/N7VtAApFyx9y9JiF9XgYgLQpd68EE/xP8819J+pltNehlZPBBWQtEHj9R8U4YiYLcI40cBw==

## What changes

`studio.folder-facts` gets one more folder that never counts as a code folder inside: `connections`, where the workspace keeps its connections (`connections/paperclip/<name>.yaml`). The rule named only the folders a registered kind places, names starting with `.` and `node_modules`. No rule is taken away, and no test was weakened, skipped or deleted.

A workspace project whose only other folder is `connections/` no longer shows Code on the rail. One with a real code folder, such as `src/` or the demo's `examples/`, shows it as before.

## Why

The format places the connection files, but their kind isn't in the kind registry: the workspace reads that folder on its own. So the facts took `connections/` for the person's code, and connecting a Paperclip put Code on the rail of a folder with no code in it.

The installed-app click test found it on main (run 46534583605, step 72, `CODE_STAYED`). Its demo is connected to a Paperclip before the step runs, so with the demo's one code file removed the rail kept Code. A click-test run with a diagnosis (run 46548827183) listed the folder at that moment: `connections` held 3 files and `examples` none. Release 0.2.1 is held on this step.

## Covers

- studio.folder-facts
