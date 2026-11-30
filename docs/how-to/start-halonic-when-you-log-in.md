# Start Halonic when you log in

Halonic can start by itself when you log in to your computer, so your
routines run on time without you opening it first. It starts in the tray
(Windows) or the menu bar (macOS) without opening a window. This page says
what runs in the background, how to turn the setting on and off, how to
stop everything, and which windows open again when you open Halonic.

## What runs in the background

For each workspace you open, Halonic starts one **engine**: a separate program
on your computer that starts routines on time, runs workflows and agents, and
records every run. The window only shows what the engine does. Closing the
window doesn't stop the engines; **Quit Halonic** does. See
[Keep routines running with the window closed](keep-routines-running-with-the-window-closed.md)
for the tray icon, its menu and what Quit does.

When Halonic starts at login:

- No window opens. The Halonic icon shows in the tray or the menu bar.
- It starts an engine for each workspace you had open when you last quit
  Halonic, and nothing else. A workspace that was deleted, moved or is no
  longer a workspace is skipped.
- Each engine checks that you trust the workspace, as it always does. A
  workspace that changed since you trusted it starts no routines until you
  review it in the window.
- If Halonic is running already, nothing happens.

In Task Manager (Windows) and Activity Monitor (macOS), Halonic shows as
**Halonic** and each engine as `halonic-agent-host`.

Halonic never runs in the background without an icon you can see. If your
desktop has no tray, a start at login exits at once and starts no engine.

## Turn it on or off

| System | Where |
| --- | --- |
| Windows | Settings › Startup › **Start Halonic when I log in** |
| macOS | Settings › Startup › **Start Halonic when I log in** |
| Linux | Not available. Halonic can't tell whether its tray icon shows, so it doesn't start in the background. |

1. Open Halonic and open Settings. You can also press Ctrl K (Cmd K on
   macOS) and type `Startup`.
2. Under **On this computer**, choose **Startup**.
3. Turn **Start Halonic when I log in** on or off.

The setting is for you only. Other people who log in to the same computer
aren't affected.

Off, Halonic starts only when you open it, and routines run only after you do.

If the switch says "Couldn't turn this on: only an installed Halonic can start
when you log in", you are running Halonic from somewhere other than where it
was installed, such as a downloads folder. Install Halonic, open the installed
copy, then turn the switch on. Turning it off always works.

### What the setting writes

Halonic adds one entry for your user, which starts Halonic with `--background`:

| System | Entry |
| --- | --- |
| Windows | The value `Halonic` under `HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Run` |
| macOS | The LaunchAgent `~/Library/LaunchAgents/com.halonic.studio.plist` |

Turning the switch off removes the entry. On Windows, uninstalling Halonic
removes it too. Use Halonic's switch rather than your system's list of startup
apps: the switch reads the entry itself, so it may still show on after you
turn Halonic off in that list.

## Stop the engines

Turning **Start Halonic when I log in** off doesn't stop engines that are
running now. To stop them:

- **Quit Halonic** from the tray or menu bar icon (or Cmd+Q on macOS) stops
  every engine, then closes Halonic. Steps that are running get up to 10
  seconds to end. Routines don't start again until you open Halonic, or until
  your next login if the setting is on.
- **Pause routines** in the same menu keeps the engines running but stops
  routines from starting new runs, in every workspace, until you choose
  **Resume routines** or quit.

## Windows that reopen

When you open Halonic after you quit it, it opens again the Studio, Inbox and
Messenger windows that were open when you quit, and puts the one you used last
in front. No other window comes back, such as quick ask or Send feedback.

Halonic keeps this list as you open and close windows. Quit writes it one
last time before it closes any window, so every window still open when you
quit comes back. A window you close yourself leaves the list, except the
last one: close them all before you quit, and only the last one you closed
comes back.

- A start at login opens no window, as above. The windows come back the next
  time you open Halonic.
- Some ways of opening Halonic bring one window to the front, even if it
  wasn't open when you quit: a run's notification opens Studio's main window,
  and Halonic Inbox or Halonic Messenger in the Start menu (Windows) opens
  that window.
- Each window opens on the workspace it showed, while that workspace is still
  in Recent, and the Inbox and the Messenger on the item and the chat they
  showed, while those are still in their lists.
- To turn this off, switch off **Reopen windows on start** in
  Settings › Startup (the host setting `windows.reopen-on-start`). Halonic
  then opens only the window you open it with, and Studio's main window
  starts on Welcome. Linux has no Startup section, so there the windows
  always reopen.

## See also

- [Keep routines running with the window closed](keep-routines-running-with-the-window-closed.md)
- [Start a routine with a signal](start-a-routine-with-a-signal.md)
