# feedback.unavailable

- Status: active
- Since: unreleased
- Source: HAL-18970 (plan on HAL-18919); the sentence is checked by Sofia on HAL-18970; "Send without a screenshot" from the sketch on HAL-18562 §4 (HAL-22275, plan OK by Liam there)

Where no screen still can be taken yet, such as on Linux on Wayland or macOS before 14, the feedback
shortcut's window shall say "Studio can't take a screenshot for feedback on this system." with
a "Send without a screenshot" text button on the left and a "Not now" button. When the person
chooses "Not now" or presses Esc, the window shall call `plugin:feedback|end`. When the person
chooses "Send without a screenshot", the window shall call `plugin:feedback|without_screenshot`,
which shows the Send feedback dialog without a crop in the Studio window where the shortcut was
pressed (`feedback.in-app`); when the shell refuses it, the window shall log why and call
`plugin:feedback|end`. The window shall never ask for a still.

## Examples

- Given Studio on Linux under Wayland,
  when the person presses Ctrl+Shift+F,
  then a small window says "Studio can't take a screenshot for feedback on this system."
- Given that window,
  when the person chooses "Not now",
  then it closes.
- Given that window,
  when the person chooses "Send without a screenshot",
  then it closes and the Send feedback dialog shows without a crop in the Studio window the shortcut was pressed in.
