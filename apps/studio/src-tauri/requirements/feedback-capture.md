# studio.src-tauri.feedback-capture

- Status: draft
- Since: unreleased
- Source: HAL-18778, in-window rework from the board (26 Nov), the Send feedback dialog in the window (HAL-19528), the whole still for the overlay's box (HAL-19893), HAL-18563 (board request on HAL-10, 25 Nov); sketch on HAL-18562; the screens in `studio.feedback.*`

When one of Studio's own windows (Studio, Halonic Inbox, Halonic Messenger) calls `plugin:feedback|start` after the person pressed the feedback shortcut in it, the shell shall take one still of that window's own area, inside its frame, in memory only, and answer the still's width and height in device pixels. When the calling window isn't focused, isn't visible or is minimised, the shell shall refuse `start` as `not_focused` and take nothing. No system-wide key shall be registered: the shortcut is heard only by the focused window. When that window hands a box to `plugin:feedback|select`, the shell shall keep only the crop of that box, drop the still and open no window: the Send feedback dialog shows in that same window, which shall get only the crop through `plugin:feedback|crop`. While the still is held, the window whose press took it shall get the whole still through `plugin:feedback|still`, for the box on its overlay, and the still shall stay held for the selection. When another window hands a box or asks for the still or the crop, the shell shall refuse it as `other_window` and leave what is held alone. The command `plugin:feedback|end` shall drop everything held. Two minutes after the press without a selection, the shell shall drop that press's still and leave a later press's alone. A box shall be whole numbers from zero up; one that is empty or reaches outside the still shall keep nothing. A still that is gone shall be refused as `gone`, and any other window shall be refused as `not_a_studio_window`.

The shortcut shall be Ctrl+Shift+F, ⌘⇧F on macOS, unless the host setting `feedback.shortcut` names another. Studio's main window shall change it only through `plugin:feedback|shortcut_set`, which shall check it and save it, and shall refuse as `invalid` what isn't a shortcut. The feedback shortcut shall not be registered with the global-shortcut plugin. The served Studio, and every window but the ones named, shall get none of these commands.

## Examples

- Given Studio's window of 1200 × 800 CSS pixels at scale 1.5,
  when the person presses Ctrl+Shift+F in it,
  then `plugin:feedback|start` answers width 1800 and height 1200, and only that window's area is held.
- Given a held still,
  when the window hands a box of 640 × 330 at (10, 20),
  then no window opens, the window gets a 640 × 330 crop through `plugin:feedback|crop`, and no still is held.
- Given a still held for Studio's window,
  when Halonic Inbox asks `plugin:feedback|still`,
  then it is refused as `other_window`, and Studio's window still gets the whole still.
- Given a held still taken two minutes ago,
  when the window hands a box,
  then it is refused as `gone`.
- Given Studio's window,
  when it hands a box with a width of -1 or 2.5,
  then it is refused and nothing is cropped.
- Given Studio's window behind another app,
  when a script in its page calls `plugin:feedback|start`,
  then it is refused as `not_focused` and no still is taken; so is a minimised or hidden window.
- Given the quick ask box or the not-available window,
  when it calls `plugin:feedback|start`,
  then it is refused as `not_a_studio_window`.
- Given a still held from a press in Studio's window,
  when Halonic Inbox hands a box,
  then it is refused as `other_window` and the still stays held.
- Given a crop kept for a box selected in Studio's window,
  when Halonic Inbox asks for the crop,
  then it is refused as `other_window` and the crop stays for Studio's window.
