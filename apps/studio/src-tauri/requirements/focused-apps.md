# studio.src-tauri.focused-apps

- Status: draft
- Since: unreleased
- Source: HAL-17903; HAL-22569 (rail entries' own windows, plan on HAL-22566); board direction HAL-17358 (one install with Studio plus focused apps); the shortcuts in `studio.installer-focused-apps`

When Halonic starts on the desktop with `--app inbox` or `--app messenger`, the shell shall open that app's own window instead of Studio's: the same page, under the window label `inbox` or `messenger`, titled "Halonic Inbox" or "Halonic Messenger" until the page sets a title, and on Windows with the AppUserModelID `<identifier>.inbox` or `<identifier>.messenger`, so it has its own taskbar entry. `--app ask` shows quick ask's box instead, which has its own window rules (`studio.src-tauri.quick-ask-window`). `--app home`, `code`, `library`, `runs` or `changes` shall open that rail entry's own window (HAL-22569), labelled with its name and titled "Halonic Runs" and so on until the page sets a title; it has no Start menu shortcut, frame, icon or AppUserModelID of its own, so it keeps Studio's icon and groups with Studio on the taskbar. An `--app` naming no app, such as `settings`, opens Studio. Halonic shall run once: a second start shall hand its arguments to the running Halonic, which opens the window they ask for, or brings it forward when it is already open, so every window shares one connection, engine lock and cache. The Inbox and Messenger windows and each rail entry's own window shall be granted the commands Studio's page calls to open and work in a workspace, as Studio's window is, while the commands that belong to Studio's window alone, such as `login_item_*`, `open_app_window` and the phone's, stay with it; a rail entry's own window shall also be granted `run_file_save`, so **Save…** on a run's file works in the Runs window; the box's window shall be granted only the commands its page calls (`studio.src-tauri.quick-ask-window`). Only the app windows, the box's included, shall be granted `show_main_window`: it takes nothing from the page and brings Studio's window forward, or opens it when it was closed, as a start without `--app` does (HAL-18188); if it can't, it is refused as `failed`, with the reason in the shell's log. Only Studio's window shall be granted `open_app_window { app, workspace }`: it opens that app's window, one per app, and keeps the workspace for its page to take once through `take_window_request`; when the window is open on the same workspace it only brings it forward, and when it is open on another it loads it again on the one asked for. It refuses a name with no app window, quick ask's included, as `unknown_app`, and an empty or longer than 2048 bytes workspace as `bad_workspace`. Only the app windows shall be granted `open_in_main_window { item }`: it brings Studio's window forward, or opens it when it was closed, and gives it the item, as the `open-in-main-window` event when its page is open and through `take_window_request` when it isn't; an empty or too long item is refused as `bad_item`. Either command that can't show its window is refused as `failed`, with the reason in the shell's log.

## Examples

- Given Halonic running with Studio's window open,
  when the Start menu's Halonic Inbox is opened,
  then an Inbox window opens beside Studio's, with its own taskbar entry, and no second Halonic keeps running.
- Given the Inbox window open and minimised,
  when Halonic Inbox is opened again,
  then that window is restored and focused, and no second Inbox window opens.
- Given Halonic started with `--app settings`,
  then Studio's window opens.
- Given Halonic started with `--app runs`,
  then a window labelled `runs` opens, titled "Halonic Runs", with Studio's icon and in Studio's taskbar group.
- Given Studio's window open on Acme,
  when its page calls `open_app_window` with `runs` and Acme's location,
  then the Runs window opens and its page takes Acme's location once; calling it again brings that window forward without loading it again.
- Given the Runs window open on Acme,
  when Studio's window calls `open_app_window` with `runs` and Globex's location,
  then that same window loads again and its page takes Globex's location.
- Given Studio's window calls `open_app_window` with `ask` or `settings`,
  then it is refused as `unknown_app` and no window opens.
- Given the Runs window open on Acme,
  when its page calls a command Studio's page calls, such as `trust_get` to open Acme,
  then the command runs as it does from the Inbox's window, and a window the shell doesn't know is still refused.
- Given the Runs window open,
  when its page calls `run_file_save` for a run's file,
  then the call reaches the shell's save as it does from Studio's window, and the same call from the Inbox's window is refused.
- Given the Runs window open and Studio's window closed,
  when the Runs page calls `open_in_main_window` with an item,
  then Studio's window opens and its page takes that item once.
- Given only the Messenger window open,
  when its page calls `show_main_window`,
  then Studio's window opens beside it, and calling it again brings that window forward without opening another.
