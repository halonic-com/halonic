# @halonicjs/app-studio

The Studio app. It holds the Studio's feature list: one
`"@halonicjs/studio-feature-<name>": "workspace:*"` dependency per feature,
kept in step with `packages/studio/features/` by `pnpm discover --fix` and
checked by `pnpm check features`. Vite builds two pages apart, so the Android app ships none of the Studio: by default the Android app's own page (`connect.html`, into `dist/connect`), and with `--mode studio` the Studio page (`studio.html`, into `dist/studio`) for the desktop app and the served Studio. `pnpm build` runs both, and `pnpm studio` serves the Studio page while you work (`studio.entry`).

On desktop the Studio page starts on the Welcome screen and opens the folders you pick with the `pick_folder` command, each with its own services and the OS keychain as its secrets, and keeps Recent in `localStorage` (`studio.open-folder`). The shell remembers each picked folder in the profile and can open it again after a restart (`reopen_folder`); the page doesn't call it yet. The served Studio opens the one workspace it serves.

- **Layer:** apps
- **Owner:** elena

## Runs in the desktop app

The desktop app registers the Inbox and Runs features. For each folder it
opens, `WorkspaceRuns` (`src/runs/`) gives both the folder's run logs, the
ones the CLI writes, through the shell's `run_*` and `fs_*` commands. While a
page listens, it reads the runs again every 10 seconds and when the window
comes to the front, and tells the page only when a run changed. The window
runs an engine of its own in the page (`src/engine/engine-service.ts`) with
models and secrets, and, where the agent host runs, the run's `stdio`
connectors and its harness agents (`studio.engine-service`). Where no agent
host runs, a workflow that needs a connector or an agent in a harness is
refused as `unavailable`, as is one whose agent lists a connector that isn't
`stdio`. An answer from the Inbox, such as Approve
or Reject, goes to that engine, and the runs are read again so the Inbox shows
the run moved on (`studio.workspace-runs`). While it is open, that engine starts
the folder's routines on time, as `halonic routines watch` does
(`studio.engine-routines`).

## Library in the desktop app

The desktop app registers the Library feature. For each open folder it gives the feature the
folder's connector files with how each connects, and a list of what the page's engine refused from
them and which of their listed tools wait for an approval. A Google connector's state is read from
its account's setup record; any other connector shows as not checked yet. An agent's Try it chat
records what its turns refused and left waiting; a run records only the tools it left waiting, not
its refusals. A Try it turn's waiting tools replace those of every connector, a run's report
replaces only its connector's, and a tool approved in the Library comes off the list. When an engine runs the folder in the background, the page opens no engine of its
own and nothing reaches the list yet. The list is kept in memory, so it starts empty each time the
folder opens. It reads the files again when one changes or the window comes to the front
(`studio.workspace-connector-status`).

## Settings in the desktop app

The desktop app registers the Settings feature too (`desktopFeatures`), so the
window opens Settings on Ctrl , (⌘ , on macOS) and from **Settings** in Ctrl K,
with every section a registered feature adds (`studio.settings`). The served
Studio registers no features yet, so it has no Settings.

## The shell

`src-tauri/` is the Tauri shell, a Cargo workspace whose root package is the
app. On desktop it opens one window with the Studio page (`studio.html`, built
into `dist/studio`; `tauri build` and `tauri dev` build it first), and on
Android one with the connect page (`dist/connect`). Tauri reads that folder
when the shell compiles, so run `pnpm build` here once before a plain
`cargo clippy` or `cargo test` (`studio.desktop-page`). On desktop, Halonic
runs once: started with `--app inbox` or `--app messenger`, as the Start menu's
Halonic Inbox and Halonic Messenger do, it opens that focused app's own window
on the same page instead, with its own taskbar entry, and a second start hands
its arguments to the running Halonic (`studio.src-tauri.focused-apps`,
`studio.installer-focused-apps`). The page reads its window's label and shows
only that app, for the workspace first in Recent, on the focused frame
(`studio.focused-app-window`, `shell.focused-apps`). Each window tells the
shell its frame's colour through `set_frame_colour`, so on Windows 11 the
title bar takes it; Windows 10 keeps the system's title bar
(`studio.window-title-bar-colour`, `studio.src-tauri.frame-colour`). Each of those windows opens where it was last, with its own
position, size and maximised state (`studio.src-tauri.window-place`). On desktop only, the
page may also call the commands for git, secrets, trust and picked folders
(`reopen_folder`, `forget_folder`), runs, the workspace's files (`fs_*`) and the agent
host (`agent_host_request`, `agent_host_stream`, `agent_host_stream_end`),
each behind its own capability in `src-tauri/capabilities/` (`desktop-*.json`)
that is local only, so the Studio the computer serves gets none of them. The
agent host commands take a route of the host's table, never a URL: the shell
starts the host for the profile and makes each call, so the launch token never
reaches the page (`src-tauri/requirements/agent-host-commands.md`). The
engine commands (`engine_request`, `engine_request_end`, `engine_stream`,
`engine_chat_stream`, `engine_stream_end`, `capabilities/desktop-engine.json`) work the same way for
the engine process that runs a window's workspace: the page names a route of
the shell's table and sends its params apart, the shell checks each param and
makes the call with the engine's token. When the page stops waiting for a
call (Stop in Try it), `engine_request_end` hangs up on the engine, which then
stops the model call. A Try it chat turn comes through `engine_chat_stream`
as lines, so its text shows as the model writes it, and Stop ends it with
`engine_stream_end`. While the shell knows no engine for the window, they
answer `engine_unavailable` (`src-tauri/requirements/engine-commands.md`).
`src-tauri/gen/android/` is the Android project, generated once by
`tauri android init` and kept in git, so changes to it show up in review.

To build the debug APK yourself you need Rust, Java 17, the Android SDK and
the NDK, with `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME` set:

```sh
cd apps/studio
pnpm exec tauri android build --debug --apk --target aarch64
```

CI builds it for arm64 and x86_64 in the `android` job and keeps the APK as
a download on the run for seven days.

## Run the desktop app from a clone

These steps take a fresh clone to a running debug Studio. They are written for
Windows 11 in PowerShell; on macOS and Linux the steps are the same, without
`.exe`. You need Git, Rust (the toolchain in `src-tauri/rust-toolchain.toml`
installs itself) and Tauri's prerequisites for your system (on Windows: the
Microsoft C++ Build Tools and WebView2, which Windows 11 has).

1. Install from the repo root: `pnpm install`. The repo needs pnpm 12.18 or
   a newer pnpm 12: `devEngines` in the root `package.json` refuses any other,
   because the repo's settings in `pnpm-workspace.yaml` (the catalog and the
   three-day wait for new releases) and its lockfile are written for pnpm 12,
   and older versions would read them differently. `packageManager` names the
   exact version, which pnpm 9.7 and newer switch to by themselves. If yours
   stops with a version error instead, run `npx pnpm@12.18.0 install` once.
2. Build the agent host, the program the shell starts beside itself:

   ```powershell
   cd apps/agent-host
   pnpm build:sea
   ```

3. Put it where the debug shell looks for it, next to its own executable.
   `tauri dev` doesn't copy it there, and Cargo leaves it in place across
   builds, so this is needed once, and again after the agent host changes:

   ```powershell
   cd ../studio
   New-Item -ItemType Directory -Force src-tauri/target/debug
   Copy-Item ../agent-host/dist/halonic-agent-host.exe src-tauri/target/debug/
   ```

4. Quit any installed Halonic (Quit Halonic in its tray menu). Halonic runs once, so a
   debug build started next to it only hands its start to the installed one.
5. Start it: `pnpm exec tauri dev`. Tauri builds the page into `dist/studio`,
   serves that folder on `http://127.0.0.1:1430` and opens the window on it.
   The navigation guard keeps that address as the app's own page only in a
   debug build (`studio.src-tauri.crates.connect.dev-server-page`). After you
   change the page, run `pnpm build` here again and reload the window, or
   start `tauri dev` again; Rust changes rebuild the shell by themselves.

To try the bundled page as an installed Halonic loads it, run
`pnpm exec tauri build --debug --no-bundle` instead of step 5, then start
`src-tauri/target/debug/halonic-studio.exe`.

## The Windows installer

`src-tauri/windows/installer.nsi` is Halonic's own NSIS template, based on
Tauri's (every change is marked "Halonic change", so a Tauri upgrade can be
merged). Run `pwsh windows/build-installer.ps1` in `src-tauri` on Windows x64:
it builds the agent host as one executable, builds the installer with
`tauri.installer.conf.json` (kept apart so plain `cargo` builds don't need the
host binary) and leaves `dist/Halonic-<version>-windows-x64-setup.exe` at the
repo root. It installs per user and puts the repo's `LICENSE` and `NOTICE` next
to the app, with `THIRD-PARTY-NOTICES.txt`: the licences of the bundled npm
libraries and of the Rust crates the app links, which the script writes to
`src-tauri/legal/` with `pnpm check:sbom --notices --cargo`. With
`-Runtime <folder>` it also ships the WSL runtime (`halonic-runtime.tar.gz` and
`halonic-runtime.json`, from `infra/wsl-image/runtime-archive.sh`) next to the
app, through `tauri.runtime.conf.json`; with `-Image <folder>`, the WSL image
the WSL setup imports (`halonic-wsl.tar.gz`, from `infra/wsl-image/build.sh`,
checked against its `sizes.json`), through `tauri.image.conf.json`. CI, the
release and the Preview always pass both. With `-PinParts`, which the release
and the Preview pass (HAL-20595), it ships only each part's pin
(`halonic-wsl.json`, `halonic-runtime.json`), and **Set up the sandbox** first
downloads the image and the runtime from the release into the profile's
`parts/` folder, with progress, or ends on **Try again** when it can't. The
agent host imports the image while it hashes the stream, and unregisters the
distro when the hash isn't the pin's. The downloaded image is deleted once the
setup is done (HAL-20593). Only the "Set up the agent sandbox" step asks Windows for
administrator rights, once, and the uninstaller asks again to remove the sandbox.

The release runs the script in two steps, `-Step build` and `-Step pack`, and
signs the sandbox helper in between, so the helper inside the installer is
signed too (HAL-7491). With `HALONIC_SANDBOX_SIGNER` set, `pack` refuses a
helper that isn't validly signed by that publisher. Until Azure signing is set up
(the repository variable `SIGNING_PUBLISHER` and the `release` environment's
Azure secrets), a release ships the installer and the helper unsigned, as
0.1.0 does (HAL-9045): the helper is built with no publisher, and nothing is
signed.

What it shows (design: the install flow, sections 2.2 to 2.7):

- One page (folder, sandbox box, desktop shortcut box), the step lines, and a
  finish page that says whether the sandbox is ready, or why not.
- **Microsoft's licence page, only with the sandbox:** srt-win, the Windows
  sandbox, needs Microsoft's `vcruntime140.dll`. While the sandbox box is
  ticked, the page's button says **Next**, and the next page shows Microsoft's
  own licence for that file, unchanged (the `license.rtf` of the pinned Visual
  C++ Redistributable, `windows/vcruntime.json`). **I Agree** installs, with the
  file; **Back** goes back to the page, with both boxes as you left them
  (HAL-17872). With the box cleared there is no licence
  page and the file isn't installed (HAL-17810, board decision on HAL-12716).
- Run again with the same version: one page with the sandbox box (or "The agent
  sandbox is set up.") and **Repair Halonic**. Without Repair it copies nothing
  but, with the sandbox box ticked, the Microsoft file, after its licence page.
- A newer Halonic already installed: a message, and nothing is installed.
- Halonic open: a message with **Retry** and **Cancel**. The installer never
  closes Halonic itself.
- **Cancel during the steps:** NSIS disables Cancel while the steps run, so the
  sandbox step ends only when Windows' administrator prompt is answered (No
  counts as refused, and the finish page says so).
- **Uninstall:** "Uninstall Halonic?" says first that workspaces aren't
  touched. **Cancel** is the default button. The box "Also remove Halonic's
  settings on this computer" starts unticked. When it is ticked, it removes
  Studio's own data folders (`com.halonic.studio` in `%APPDATA%` and
  `%LOCALAPPDATA%`, which hold Recent and appearance), the profile folder's
  `trust` folder and every workspace's `harness-settings`. Runs, records and
  the rest of the profile folder stay, because the CLI shares them. API keys
  stay in Windows Credential Manager.
- **The sandbox on uninstall:** when the sandbox's Windows account or group is
  there, the uninstaller runs `halonic-agent-host --sandbox-remove`
  (`sandbox-remove.ps1`), and Windows asks for administrator rights once.
  When nothing was set up, it asks nothing. If the person says No, or the
  removal stops, the last page says the account and firewall filters are
  still there, and that installing and uninstalling again removes them. An
  update never removes the sandbox. A silent uninstall removes it only from
  an elevated prompt.

Silent (`/S`) and passive installs show none of this and skip the sandbox step;
`/S /SANDBOX=1` from an elevated prompt runs it. Without administrator rights
a silent install can't let anyone answer Windows' prompt, so it skips the step
even with `/SANDBOX=1`. `/SANDBOX=1` also installs Microsoft's
`vcruntime140.dll` for the step, without the licence page; a silent install
without it installs no such file. An update keeps the file where an earlier
install has it.

**With administrator rights** (an elevated prompt, or "Run as administrator")
the installer and uninstaller start nothing from the install folder, which the
user can write, except the signed helper, held open while Windows starts it.
The installer skips the take-back and the check after the helper, so its pages
say the sandbox is set up, not checked; Settings › Agent sandbox checks it. The
run-again page offers the sandbox step without checking the installed one. The
uninstaller skips the clean-up of the sessions' access entries and starts the
helper with `remove` itself, after `net.exe` from System32 says whether the
account or group is there; its last page says the sandbox may still have
access to some of the user's folders, and how to end that.
A signed release starts the helper, with or without those rights, only when
Windows trusts its signature, read through the file it holds open, and it names
the publisher built into the installer; otherwise its pages say the helper
isn't signed by that publisher. Builds without a publisher check none.
`uninstall.exe` and the earlier version's uninstaller an update runs still run
from the install folder.
`/RELAUNCH` reopens Halonic after a silent install.

The `installer-windows` CI job builds it, walks the pages and the messages
(the pictures are in the job's artifacts), installs it silently into a
temporary folder, and uninstalls it through its pages, removing the sandbox.
The runner is an administrator, so CI never sees Windows' prompt: the refused
removal needs a desktop Windows machine. Signing is not built yet.

## Listed tools in the desktop app

`WorkspaceListedTools` (`src/library/`) reviews and approves a connector's listed tools the way
`halonic tools review` and `approve` do. It checks the folder's trust as it is now, starts nothing
if it isn't trusted, reads the server again through the agent host (`src/connect/`) and keeps
approvals in the profile's `tool-approvals`, which the CLI on the same system reads too (for the
WSL sandbox, see below). It starts no `http` connector yet (`studio.workspace-listed-tools`).

On Windows with the WSL sandbox, the agent host runs in Halonic's distro with the distro's own
profile, so Studio's approvals live there, in a folder every sandbox session is denied. The
`halonic` CLI in a Windows terminal keeps its own approvals in your Windows profile. The two
never meet, so you approve a tool once in Studio and once in the CLI. That is on purpose: sharing
one store would mean mounting a folder of your Windows profile into the distro, which mounts no
Windows drive, and anything that got out of a session there could then forge approvals the
Windows side trusts (HAL-22205).
