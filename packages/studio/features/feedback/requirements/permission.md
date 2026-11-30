# feedback.permission

- Status: draft
- Since: unreleased
- Source: HAL-18817 (plan OK by Liam on HAL-22271); the words from Sofia's sketch on HAL-18562 §4, and the restart line asked for by Liam on HAL-22271; the window in `studio.src-tauri.feedback-permission`

When macOS doesn't let Studio capture the screen, the feedback shortcut's explainer shall say "Allow screen capture for feedback", why macOS needs it, that Studio takes one picture when the person presses their current shortcut and keeps only the area they select, and the three steps of the sketch, with "Not now" and "Continue". The window shall ask macOS nothing until the person chooses Continue: no first-use prompt shall come from a key press. When Continue answers `granted`, the window shall close. When it answers anything else, and when Continue was used before, the window shall say that macOS lets Studio capture the screen only after it restarts, and offer "Open System Settings" in Continue's place, which opens Screen & System Audio Recording. When the person chooses "Not now" or presses Esc, the window shall call `plugin:feedback|end`.

## Examples

- Given macOS, Screen Recording not allowed and the shortcut ⌘⌥F,
  when the person presses it,
  then the explainer says "Studio takes one picture when you press ⌘⌥F and keeps only the area you select." and macOS shows no prompt.
- Given the explainer,
  when the person chooses Continue, allows Studio in macOS' prompt, and macOS answers `not_granted`,
  then the window says Studio must restart and offers "Open System Settings".
- Given Continue was used before,
  when the explainer opens,
  then it offers "Open System Settings" instead of Continue.
