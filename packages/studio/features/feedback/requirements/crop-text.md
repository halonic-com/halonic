# feedback.crop-text

- Status: active
- Since: unreleased
- Source: HAL-19893; Sofia's UX acceptance row B7 on HAL-20245 (WCAG 1.1.1)

When the Send feedback dialog shows the crop (`feedback.send-window`), the Feedback feature shall
give the crop the role of an image named "Selected area of {App} · {Window title}", from the window
the shortcut was pressed in and leaving out what's empty, or "Selected area" when the dialog is given
no app or window. The feature shall leave the focus where it is when the crop shows.

## Examples

- Given the shortcut pressed in "Runs · Acme · Halonic",
  when the crop shows in the Send feedback dialog,
  then a screen reader reads an image "Selected area of Halonic · Runs · Acme", and the text field keeps the focus.
- Given the dialog given no app or window,
  when the crop shows,
  then the image is named "Selected area".
