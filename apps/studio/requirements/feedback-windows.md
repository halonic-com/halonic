# studio.feedback-windows

- Status: active
- Since: unreleased
- Source: HAL-18970 (plan on HAL-18919), the explainer from HAL-18817; the windows in `studio.src-tauri.feedback-capture`; what they show in `feedback.overlay`, `feedback.unavailable` and `feedback.permission`

When the desktop app's page loads in the window labelled `feedback-unavailable`, it shall show only the window that says screen capture isn't available. When it loads in the window labelled `feedback-permission`, it shall show only the Screen Recording explainer (`feedback.permission`), with the shortcut the shell handed it. The two windows shall open no workspace and show none of Studio's window: no Welcome, title bar tabs, places or status bar. The selection overlay and the Send feedback dialog have no window of their own: they show inside the Studio window where the shortcut was pressed (`feedback.overlay`, `feedback.in-app`, `feedback.send-window`).

## Examples

- Given the page in the window labelled `feedback-unavailable`,
  when it loads,
  then it says "Studio can't take a screenshot for feedback on this system." and nothing else of Studio.
- Given the page in the window labelled `feedback-permission` and the shortcut Ctrl+Alt+F,
  when it loads,
  then it shows only the explainer, which names Ctrl+Alt+F, and nothing else of Studio.
